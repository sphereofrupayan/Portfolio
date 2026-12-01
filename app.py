from flask import Flask, request, jsonify, send_from_directory
from groq import Groq
from dotenv import load_dotenv
import os
from pathlib import Path
import requests
import google.generativeai as genai

env_path = Path(__file__).parent / ".env"
load_dotenv(dotenv_path=env_path)
    
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
gemini_model = genai.GenerativeModel("gemini-2.5-flash") if GEMINI_API_KEY else None
app = Flask(__name__, static_folder=".", static_url_path="")


GROQ_API_KEY = os.getenv("GROQ_API_KEY")
client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None
CRICKET_API_KEY = os.getenv("CRICKET_API_KEY")
OPENWEATHER_API_KEY = os.getenv("OPENWEATHER_API_KEY")

with open("knowledge.txt", "r", encoding="utf-8") as file:
    knowledge = file.read()
@app.route("/")
def home():
    return send_from_directory(".", "index.html")


@app.route("/chat", methods=["POST"])
def chat():

    data = request.get_json()
    user_message = data.get("message", "")
    message = user_message.lower()

    if "score" in message or "cricket" in message or "match" in message:

        try:
            url = f"https://api.cricapi.com/v1/currentMatches?apikey={CRICKET_API_KEY}&offset=0"

            response = requests.get(url)
            cricket_data = response.json()

            if cricket_data.get("status") == "success" and cricket_data.get("data"):

                match = cricket_data["data"][0]

                reply = (
                    f"🏏 {match['name']}\n\n"
                    f"Status: {match['status']}"
                )

            else:
                reply = "Sorry, I couldn't find any live cricket matches."

        except Exception:
            reply = "Unable to fetch cricket information."

        return jsonify({"reply": reply})

    
    weather_keywords = [
        "weather",
        "temperature",
        "forecast",
        "rain",
        "humidity",
        "hot",
        "cold",
        "climate"
    ]

    if any(keyword in message for keyword in weather_keywords):

        city = "Vellore"

        if " in " in message:
            city = user_message.lower().split(" in ", 1)[1].strip().title()

        try:
            url = (
                f"https://api.openweathermap.org/data/2.5/weather?"
                f"q={city}&appid={OPENWEATHER_API_KEY}&units=metric"
            )

            response = requests.get(url)
            weather_data = response.json()

            if weather_data.get("cod") == 200:

                temperature = weather_data["main"]["temp"]
                feels_like = weather_data["main"]["feels_like"]
                humidity = weather_data["main"]["humidity"]
                description = weather_data["weather"][0]["description"]
                wind_speed = weather_data["wind"]["speed"]

                reply = (
                    f"🌤 Weather in {city}\n\n"
                    f"🌡 Temperature: {temperature}°C\n"
                    f"🤗 Feels Like: {feels_like}°C\n"
                    f"☁ Condition: {description.title()}\n"
                    f"💧 Humidity: {humidity}%\n"
                    f"💨 Wind Speed: {wind_speed} m/s"
                )

            else:
                reply = "Sorry, I couldn't find weather information for '{city}'."

        except Exception:
            reply = "Unable to fetch weather information."

        return jsonify({"reply": reply})
    
        
    prompt = f"""
You are AyronAI.

You are the personal AI assistant of Rupayan Chattaraj.

Your primary purpose is to answer questions about Rupayan's portfolio, projects, education, skills, achievements, experience, and contact information.

Write in a calm, professional, human tone. Answer the question directly, without repeating a greeting, asking "How can I help?", or reintroducing yourself unless the user asks who you are.

Your response will appear in a small chat panel. Make it easy to scan:
- Give a concise answer first, followed by at most 5 short bullet points when useful.
- Use Markdown only for short headings (###), bullets, **bold** terms, links, and inline code.
- Never reproduce, quote, or dump the source material. Do not use tables, pipes (|), divider lines (---), or repeated punctuation.
- Keep the complete response under 180 words unless the user explicitly requests detail.

Use ONLY the portfolio information below.

If the answer is not present, politely say:
'I don't have that information yet.'

Portfolio Information:

{knowledge}

User Question:

{user_message}
"""


    try:
        if client is None:
            raise RuntimeError("GROQ_API_KEY is not configured")

        response = client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[
                {
                    "role": "system",
                    "content": prompt
                },
                {
                    "role": "user",
                    "content": user_message
                }
            ],
            temperature=0.3,
            max_tokens=350
        )

        answer = response.choices[0].message.content


    except Exception as e:

        print("Groq failed:", e)

        try:
            
            gemini_response = gemini_model.generate_content(prompt)

            answer = gemini_response.text

        except Exception as gemini_error:

            print("Gemini failed:", gemini_error)

            answer = "Sorry, both AI services are currently unavailable."


    return jsonify({"reply": answer})

if __name__ == "__main__":
    app.run(debug=True)
