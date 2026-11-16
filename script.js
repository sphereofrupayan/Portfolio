(function moveStudioFooter() {
    const showcase = document.getElementById('laptop-showcase');
    const studioFooter = document.querySelector('.studio-footer');
    const scene = showcase?.querySelector('.laptop-scene');

    if (!showcase || !studioFooter || !scene) return;

    studioFooter.appendChild(scene);
    showcase.remove();
})();

(function trackStudioEyes() {
    const character = document.getElementById('deskCharacter');
    const pupils = character ? character.querySelectorAll('.character-pupil') : [];
    if (!character || !pupils.length) return;

    let eyeFrame = 0;
    let pointerX = 0;
    let pointerY = 0;

    function updateCharacterEyes() {
        eyeFrame = 0;
        const bounds = character.getBoundingClientRect();
        const deltaX = pointerX - (bounds.left + bounds.width / 2);
        const deltaY = pointerY - (bounds.top + bounds.height * 0.39);
        const distance = Math.hypot(deltaX, deltaY);
        const travel = Math.min(3.5, distance);
        const x = distance ? deltaX / distance * travel : 0;
        const y = distance ? deltaY / distance * travel : 0;

        pupils.forEach(pupil => {
            pupil.style.transform = `translate(${x}px, ${y}px)`;
        });
    }

    function queueEyeUpdate(event) {
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (!eyeFrame) eyeFrame = requestAnimationFrame(updateCharacterEyes);
    }

    function resetCharacterEyes() {
        pupils.forEach(pupil => {
            pupil.style.transform = '';
        });
    }

    window.addEventListener('pointermove', queueEyeUpdate, { passive: true });
    window.addEventListener('blur', resetCharacterEyes);
    document.addEventListener('pointerleave', resetCharacterEyes);
})();

(function () {
    const feedbackToast = document.getElementById('feedback-toast');
    if (!feedbackToast) return;

    const dismissButton = feedbackToast.querySelector('.feedback-toast-close');
    const feedbackLink = feedbackToast.querySelector('.feedback-toast-copy a');
    if (!dismissButton || !feedbackLink) return;

    const DISPLAY_DURATION = 2000;
    const PROMPT_INTERVAL = 10000;
    let dismissTimer;
    let shownAt;
    let remaining = DISPLAY_DURATION;
    let isPaused = false;

    function dismiss() {
        window.clearTimeout(dismissTimer);
        feedbackToast.classList.remove('is-visible');
        window.setTimeout(() => {
            feedbackToast.hidden = true;
        }, 350);
    }

    function showPrompt() {
        window.setTimeout(showPrompt, PROMPT_INTERVAL);
        if (!feedbackToast.hidden) return;

        feedbackToast.hidden = false;
        requestAnimationFrame(() => {
            feedbackToast.classList.add('is-visible');
            startDismissTimer();
        });
    }

    function startDismissTimer() {
        if (isPaused || feedbackToast.hidden) return;
        shownAt = Date.now();
        dismissTimer = window.setTimeout(dismiss, remaining);
    }

    function pauseDismissTimer() {
        if (isPaused || feedbackToast.hidden) return;
        isPaused = true;
        window.clearTimeout(dismissTimer);
        remaining = Math.max(0, remaining - (Date.now() - shownAt));
    }

    function resumeDismissTimer() {
        if (!isPaused || feedbackToast.matches(':hover') || feedbackToast.contains(document.activeElement)) return;
        isPaused = false;
        startDismissTimer();
    }

    window.setTimeout(showPrompt, PROMPT_INTERVAL);

    dismissButton.addEventListener('click', dismiss);
    feedbackToast.addEventListener('pointerenter', pauseDismissTimer);
    feedbackToast.addEventListener('pointerleave', resumeDismissTimer);
    feedbackToast.addEventListener('focusin', pauseDismissTimer);
    feedbackToast.addEventListener('focusout', resumeDismissTimer);
    feedbackToast.addEventListener('keydown', event => {
        if (event.key === 'Escape') dismiss();
    });
})();

(function () {
    const canvas = document.getElementById('orbit-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const wrapper = canvas.parentElement;

    const TECHS = [
        { name: 'C++',        ring: 0, color: '#1da9c0', img: 'logos/c++.png' },
        { name: 'C',          ring: 0, color: '#1da9c0', img: 'logos/C.png' },
        { name: 'Java',       ring: 0, color: '#1da9c0', img: 'logos/java.png' },
        { name: 'Python',     ring: 0, color: '#1da9c0', img: 'logos/Python.png' },
        { name: 'MySQL',      ring: 1, color: '#a78bfa', img: 'logos/mysql.png' },
        { name: 'RENDER',     ring: 1, color: '#a78bfa', img: 'logos/render.png' },
        { name: 'HTML',       ring: 1, color: '#a78bfa', img: 'logos/HTML.png' },
        { name: 'CSS',        ring: 1, color: '#a78bfa', img: 'logos/CSS.png' },
        { name: 'JavaScript', ring: 1, color: '#a78bfa', img: 'logos/Javascript.png' },
        { name: 'React',      ring: 1, color: '#a78bfa', img: 'logos/Reactjs.png' },
        { name: 'Node.js',    ring: 2, color: '#f97316', img: 'logos/Nodejs.png' },
        { name: 'EmailJS',    ring: 2, color: '#f97316', img: 'logos/emailjs.png' },
        { name: 'Canva',      ring: 2, color: '#f97316', img: 'logos/canva.png' },
        { name: 'Figma',      ring: 2, color: '#f97316', img: 'logos/figma.png' },
        { name: 'VS Code',    ring: 2, color: '#f97316', img: 'logos/VSCode.png' },
        { name: 'GitHub',     ring: 2, color: '#f97316', img: 'logos/github.png' },
        { name: 'Postman',    ring: 2, color: '#f97316', img: 'logos/Postman.png' }
    ];

    const RING_FRACS = [0.20, 0.34, 0.48];
    const RING_SPEED = [0.00044, 0.00032, 0.00024];
    const RING_DIR   = [1, -1, 1];
    const ICON_FRAC  = 0.085;

    const groups = [[], [], []];
    TECHS.forEach(t => groups[t.ring].push(t));
    groups.forEach(g => g.forEach((t, i) => { t.angle = (2 * Math.PI / g.length) * i; }));

    TECHS.forEach(t => {
        const img = new Image();
        img.src = t.img;
        img.onload  = () => { t._img = img; };
        img.onerror = () => { t._img = null; };
    });

    let W, H, CX, CY, dpr, minSide;
    let hovered = null;
    let lastTs = null;

    function resize() {
        const rect = wrapper.getBoundingClientRect();
        W = rect.width  || window.innerWidth * 0.65;
        H = rect.height || window.innerHeight * 0.7;
        dpr = window.devicePixelRatio || 1;
        canvas.width  = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width  = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        CX = W / 2; CY = H / 2;
        const iconPad = Math.min(W, H) * ICON_FRAC * 2.2;
        minSide = Math.min(W, H) - iconPad * 2;
    }

    function drawIcon(tech, x, y, scaleMul, isHovered) {
        const iconR = Math.min(minSide * ICON_FRAC * scaleMul, 46);
        ctx.save();
        ctx.translate(x, y);
        if (isHovered) { ctx.shadowColor = tech.color; ctx.shadowBlur = iconR; }
        if (tech._img) {
            ctx.drawImage(tech._img, -iconR, -iconR, iconR * 2, iconR * 2);
        } else {
            ctx.beginPath();
            ctx.arc(0, 0, iconR, 0, Math.PI * 2);
            ctx.fillStyle = tech.color + '28';
            ctx.fill();
            ctx.strokeStyle = tech.color;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.font = `700 ${Math.round(iconR * 0.48)}px 'Poppins'`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(tech.name.slice(0, 3), 0, 0);
        }
        ctx.restore();
    }

    function drawTooltip(tech, x, y) {
        const pad = 10;
        const fSize = Math.max(12, minSide * 0.022);
        ctx.font = `600 ${fSize}px 'Poppins'`;
        const tw = ctx.measureText(tech.name).width;
        const bw = tw + pad * 2, bh = fSize + pad * 1.4;
        let bx = Math.max(6, Math.min(W - bw - 6, x - bw / 2));
        let by = y - 70;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 8);
        ctx.fillStyle = 'rgba(17,17,17,0.92)';
        ctx.fill();
        ctx.strokeStyle = tech.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tech.name, bx + bw / 2, by + bh / 2);
        ctx.restore();
    }

    function frame(ts) {
        if (!lastTs) lastTs = ts;
        const dt = Math.min(ts - lastTs, 50);
        lastTs = ts;
        ctx.clearRect(0, 0, W, H);

        groups.forEach((g, ri) => {
            const rad = minSide * RING_FRACS[ri];
            g.forEach(t => {
                t.angle += RING_SPEED[ri] * RING_DIR[ri] * dt;
                t.x = CX + rad * Math.cos(t.angle);
                t.y = CY + rad * Math.sin(t.angle);
            });
        });

        TECHS.forEach(t => {
            if (t === hovered) return;
            ctx.globalAlpha = 0.88;
            drawIcon(t, t.x, t.y, 1.0, false);
            ctx.globalAlpha = 1;
        });

        if (hovered && hovered.x != null) {
            drawIcon(hovered, hovered.x, hovered.y, 1.25, true);
            drawTooltip(hovered, hovered.x, hovered.y);
        }

        requestAnimationFrame(frame);
    }

    canvas.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left, my = e.clientY - rect.top;
        const threshold = minSide * ICON_FRAC * 1.6;
        let found = null;
        for (const t of TECHS) {
            if (t.x == null) continue;
            const dx = t.x - mx, dy = t.y - my;
            if (dx * dx + dy * dy < threshold * threshold) { found = t; break; }
        }
        hovered = found;
        canvas.style.cursor = found ? 'pointer' : 'default';
    });

    canvas.addEventListener('mouseleave', () => { hovered = null; });

    window.addEventListener('resize', () => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        resize();
    });

    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            resize();
            requestAnimationFrame(frame);
        });
    });
})();


const words = [
    "Creative", "Full Stack", "Frontend", "Backend",
    "Web", "UI/UX", "Visual", "Artistic", "Application", "Innovation"
];
let current = 0;
const changingWord = document.getElementById("changing-word");

setInterval(() => {
    current = (current + 1) % words.length;
    changingWord.style.opacity = 0;
    setTimeout(() => {
        changingWord.textContent = words[current];
        changingWord.style.opacity = 1;
    }, 200);
}, 1000);


(function () {

    const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
            } else {
                entry.target.classList.remove('visible');
            }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

    const RESUME_TEXT =
         "Explore my technical journey, development experience, projects, and problem-solving expertise in software engineering.";
    const typewriterEl = document.querySelector('.typewriter-text');
    const resumeCard   = document.querySelector('.resume-card');

    if (!typewriterEl || !resumeCard) return;

    let typingTimer   = null;
    let isTyping      = false;

    function startTyping() {
        if (isTyping) return;
        isTyping = true;
        typewriterEl.textContent = '';
        let i = 0;

        function typeChar() {
            if (!isTyping) return;
            if (i < RESUME_TEXT.length) {
                typewriterEl.textContent += RESUME_TEXT[i++];
                typingTimer = setTimeout(typeChar, 28);
            } else {
                typingTimer = setTimeout(() => {
                    typewriterEl.textContent = '';
                    i = 0;
                    typeChar();
                }, 1200);
            }
        }

        typeChar();
    }

    function resetTyping() {
        clearTimeout(typingTimer);
        isTyping = false;
        typewriterEl.textContent = '';
    }

    const typeObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                startTyping();
            } else {
                resetTyping();
            }
        });
    }, { threshold: 0.3 });

    typeObserver.observe(resumeCard);

})();




const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('show');
    }
  });
});

document.querySelectorAll('.hidden').forEach(el => {
  observer.observe(el);
});

(function () {
  emailjs.init("RmnauhFBq3Gxd7Ujo");
})();

window.addEventListener("load", () => {
  const form = document.getElementById("contact-form");

  form.addEventListener("submit", function (event) {
    event.preventDefault();

    const name = document.getElementById("name").value.trim();
    const email = document.getElementById("email").value.trim();
    const message = document.getElementById("message").value.trim();

    const nameRegex = /^[A-Za-z ]{5,}$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!nameRegex.test(name)) {
      alert("Name must be at least 5 letters and contain only alphabets.");
      return;
    }

    if (!emailRegex.test(email)) {
      alert("Enter a valid email address.");
      return;
    }

    if (message.length < 5) {
      alert("Question must be at least 5 characters.");
      return;
    }

    emailjs.send("service_jphufyv", "template_yfjshtq", {
      name: name,
      email: email,
      message: message
    })
    .then(() => {
      return emailjs.send("service_jphufyv", "template_768155o", {
        to_email: email,
        to_name: name
      });
    })
    .then(() => {
    alert("Message sent successfully! Please check your inbox for a confirmation email.");
    form.reset();
})
    .catch((error) => {
      console.error(error);
      alert("Failed to send message.");
    });
  });
});

const connectForm = document.getElementById("connect-form");

if (connectForm) {
  connectForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const name = document
      .getElementById("connect-name")
      .value
      .trim();

    const email = document
      .getElementById("connect-email")
      .value
      .trim();

    const message = document
      .getElementById("connect-message")
      .value
      .trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (/\d/.test(name)) {
      alert("Name should not contain digits.");
      return;
    }

    if (!/^[A-Za-z ]+$/.test(name)) {
      alert("Name should only contain alphabets and spaces.");
      return;
    }

    if (name.length < 5) {
      alert("Name must be at least 5 characters long.");
      return;
    }
    if (!emailRegex.test(email)) {
      alert("Please enter a valid email address.");
      return;
    }
    if (message.length < 5) {
      alert("Description must be at least 5 characters long.");
      return;
    }
    emailjs.send("service_jphufyv", "template_yfjshtq", {
      name: name,
      email: email,
      message: message
    })
    .then(() => {
      return emailjs.send(
        "service_jphufyv",
        "template_768155o",
        {
          to_email: email,
          to_name: name
        }
      );
    })
    .then(() => {
      alert(
        "Message sent successfully! Please check your inbox for a confirmation email."
      );

      connectForm.reset();
    })
    .catch((error) => {
      console.error("EmailJS Error:", error);

      alert(
        "Failed to send message. Please try again."
      );
    });
  });
}

function copyEmail(event) {
    event.preventDefault();

    const email = "rupayanchattaraj@gmail.com";

    navigator.clipboard.writeText(email)
        .then(() => {
            alert("Mail copied to clipboard!");
        })
        .catch(err => {
            console.error("Failed to copy email:", err);
        });
}

(function () {
    const container = document.querySelector('.testimonials-container');
    if (!container) return;

    const cards = container.querySelectorAll('.testimonial-card');
    if (cards.length <= 1) return; 

    let currentIndex = 0;
    const totalCards = cards.length;
    const displayDuration = 5500;

    function advanceAutomatedSlide() {
        cards[currentIndex].classList.remove('active');
        currentIndex = (currentIndex + 1) % totalCards;
        cards[currentIndex].classList.add('active');
    }
    setInterval(advanceAutomatedSlide, displayDuration);
})();

document.addEventListener("DOMContentLoaded", () => {
    const aboutTexts = document.querySelectorAll(".about-carousel .about-text");
    const prevBtn = document.querySelector(".carousel-nav.prev");
    const nextBtn = document.querySelector(".carousel-nav.next");
    let currentIndex = 0;
    function updateCarousel(newIndex) {
        if (newIndex === currentIndex) return;
        aboutTexts[currentIndex].classList.remove("active");
        currentIndex = newIndex;
        aboutTexts[currentIndex].classList.add("active");
    }

    if (aboutTexts.length > 1 && prevBtn && nextBtn) {
        nextBtn.addEventListener("click", () => {
            const nextIndex = (currentIndex + 1) % aboutTexts.length;
            updateCarousel(nextIndex);
        });

        prevBtn.addEventListener("click", () => {
            const prevIndex = (currentIndex - 1 + aboutTexts.length) % aboutTexts.length;
            updateCarousel(prevIndex);
        });
    }
});

document.addEventListener("DOMContentLoaded", () => {
    const carousel = document.querySelector(".leetcode-carousel");
    if (!carousel) return;

    const cards = Array.from(carousel.querySelectorAll(".leetcode-card"));
    const dots = Array.from(carousel.querySelectorAll(".leetcode-carousel-dots button"));
    const prevBtn = carousel.querySelector(".leetcode-carousel-nav.prev");
    const nextBtn = carousel.querySelector(".leetcode-carousel-nav.next");
    let currentIndex = cards.findIndex(card => card.classList.contains("is-active"));
    if (currentIndex < 0) currentIndex = 0;
    if (!cards.length || dots.length !== cards.length || !prevBtn || !nextBtn) return;

    function showProfile(index) {
        currentIndex = (index + cards.length) % cards.length;
        cards.forEach((card, i) => {
            const isActive = i === currentIndex;
            card.classList.toggle("is-active", isActive);
            card.setAttribute("aria-hidden", String(!isActive));
            dots[i].classList.toggle("active", isActive);
            dots[i].setAttribute("aria-current", String(isActive));
        });
    }

    prevBtn.addEventListener("click", () => showProfile(currentIndex - 1));
    nextBtn.addEventListener("click", () => showProfile(currentIndex + 1));
    dots.forEach((dot, i) => dot.addEventListener("click", () => showProfile(i)));
    carousel.addEventListener("keydown", event => {
        if (event.key === "ArrowLeft") {
            event.preventDefault();
            showProfile(currentIndex - 1);
        }
        if (event.key === "ArrowRight") {
            event.preventDefault();
            showProfile(currentIndex + 1);
        }
    });
    showProfile(currentIndex);
});

(function () {
    const canvas = document.getElementById('bubble-canvas');
    const stage = document.querySelector('.magnetic-art-stage');
    if (!canvas || !stage) return;

    const ctx = canvas.getContext('2d');
    const mirrorCanvas = document.getElementById('bubble-canvas-right');
    const mirrorCard = document.querySelector('.about-card');
    const mirrorCtx = mirrorCanvas ? mirrorCanvas.getContext('2d') : null;
    const offscreen = document.createElement('canvas');
    const offscreenCtx = offscreen.getContext('2d', { willReadFrequently: true });
    const palette = ['#f5f7ff', '#b9fff1', '#8cdcff', '#d4b7ff', '#ffb8c4', '#ffd88a'];
    const sequence = ['RC', 'AI', 'JS', 'PY'];
    let particles = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let animationFrame;
    let lastTime = 0;
    let sequenceIndex = 0;
    const pointer = { x: 0, y: 0, active: false };

function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function buildTargets(text) {
    const w = Math.round(width), h = Math.round(height);
    offscreen.width = w;
    offscreen.height = h;
    offscreenCtx.clearRect(0, 0, w, h);
    offscreenCtx.fillStyle = '#fff';
    offscreenCtx.textAlign = 'center';
    offscreenCtx.textBaseline = 'alphabetic';

    // fit using the real glyph box, with padding so nothing touches the edge
    let fontSize = Math.min(w * 0.52, h * 0.82);
    offscreenCtx.font = `700 ${fontSize}px Orbitron, sans-serif`;
    let m = offscreenCtx.measureText(text);
    let tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    let th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const scale = Math.min((w * 0.84) / tw, (h * 0.78) / th, 1);
    fontSize *= scale;

    offscreenCtx.font = `700 ${fontSize}px Orbitron, sans-serif`;
    m = offscreenCtx.measureText(text);
    th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const baselineY = (h - th) / 2 + m.actualBoundingBoxAscent; // true vertical centre
    offscreenCtx.fillText(text, w / 2, baselineY);

    const pixels = offscreenCtx.getImageData(0, 0, w, h).data;
    const targets = [];
    const step = width < 600 ? 3 : 4;
    for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
            if (pixels[(y * w + x) * 4 + 3] > 100) targets.push({ x, y }); // no random drop
        }
    }
    return shuffle(targets); // shuffled, so any leftover is spread evenly, not just the bottom
}
function makeParticle(index, rect) {
    const corner = index % 4;
    return {
        x: (corner % 2 === 0 ? -rect.left : window.innerWidth - rect.left) + (Math.random() - 0.5) * 60,
        y: (corner < 2 ? -rect.top : window.innerHeight - rect.top) + (Math.random() - 0.5) * 60,
        tx: 0, ty: 0, vx: 0, vy: 0,
        size: Math.random() * 1.7 + 0.65,
        color: palette[index % palette.length],
        phase: Math.random() * Math.PI * 2
    };
}

    function resize() {
        const rect = stage.getBoundingClientRect();
        width = rect.width;
        height = rect.height;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (mirrorCanvas && mirrorCard) {
            const mirrorRect = mirrorCard.getBoundingClientRect();
            mirrorCanvas.width = Math.round(mirrorRect.width * dpr);
            mirrorCanvas.height = Math.round(mirrorRect.height * dpr);
            mirrorCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        particles = buildTargets(sequence[sequenceIndex]).map((target, index) => {
    const corner = index % 4;
    const originX = (corner % 2 === 0 ? -rect.left : window.innerWidth - rect.left) + (Math.random() - 0.5) * 60;
    const originY = (corner < 2 ? -rect.top : window.innerHeight - rect.top) + (Math.random() - 0.5) * 60;
    return {
        x: originX,
        y: originY,
        tx: target.x,
        ty: target.y,
        vx: 0,
        vy: 0,
        size: Math.random() * 1.7 + 0.65,
        color: palette[index % palette.length],
        phase: Math.random() * Math.PI * 2
    };
});
    }

  function startNextShape() {
    sequenceIndex = (sequenceIndex + 1) % sequence.length;
    const targets = buildTargets(sequence[sequenceIndex]);
    const rect = stage.getBoundingClientRect();
    particles.forEach((particle, index) => {
        const corner = index % 4;
        particle.x = (corner % 2 === 0 ? -rect.left : window.innerWidth - rect.left) + (Math.random() - 0.5) * 60;
        particle.y = (corner < 2 ? -rect.top : window.innerHeight - rect.top) + (Math.random() - 0.5) * 60;
        const target = targets[index % targets.length];
        particle.tx = target.x;
        particle.ty = target.y;
        particle.vx = 0;
        particle.vy = 0;
    });
}

    function draw(time) {
        const delta = Math.min((time - lastTime) / 16.67 || 1, 2);
        lastTime = time;
        ctx.clearRect(0, 0, width, height);

        particles.forEach(particle => {
            const dx = particle.tx - particle.x;
            const dy = particle.ty - particle.y;
            const distance = Math.max(16, Math.hypot(dx, dy));
            const pointerDx = pointer.x - particle.x;
            const pointerDy = pointer.y - particle.y;
            const pointerDistance = Math.max(20, Math.hypot(pointerDx, pointerDy));
            const pointerForce = pointer.active ? Math.max(0, 1 - pointerDistance / 150) * 1.8 : 0;

            particle.vx += dx * 0.008 * delta - pointerDx / pointerDistance * pointerForce * delta;
            particle.vy += dy * 0.008 * delta - pointerDy / pointerDistance * pointerForce * delta;
            particle.vx += Math.sin(time * 0.0012 + particle.phase) * 0.018 * delta;
            particle.vy += Math.cos(time * 0.001 + particle.phase) * 0.018 * delta;
            particle.vx *= 0.9;
            particle.vy *= 0.9;
            particle.x += particle.vx * delta;
            particle.y += particle.vy * delta;

            ctx.globalAlpha = Math.min(0.92, 0.3 + 18 / distance);
            ctx.fillStyle = particle.color;
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.globalAlpha = 1;
        if (mirrorCanvas && mirrorCtx && mirrorCard) {
            const mirrorRect = mirrorCard.getBoundingClientRect();
            mirrorCtx.clearRect(0, 0, mirrorRect.width, mirrorRect.height);
            mirrorCtx.globalAlpha = 0.8;
            mirrorCtx.drawImage(canvas, 0, 0, width, height, 0, 0, mirrorRect.width, mirrorRect.height);
            mirrorCtx.globalAlpha = 1;
        }
        animationFrame = requestAnimationFrame(draw);
    }

    stage.addEventListener('pointermove', event => {
        const rect = stage.getBoundingClientRect();
        pointer.x = event.clientX - rect.left;
        pointer.y = event.clientY - rect.top;
        pointer.active = true;
    });
    stage.addEventListener('pointerleave', () => { pointer.active = false; });
    window.addEventListener('resize', resize);
    resize();
    setInterval(startNextShape, 4200);
    animationFrame = requestAnimationFrame(draw);
    window.addEventListener('pagehide', () => cancelAnimationFrame(animationFrame), { once: true });
})();


document.addEventListener("DOMContentLoaded", () => {
    const skillsSection = document.querySelector('.ProfessionalSkills');
    
    const observerOptions = {
        root: null,
        rootMargin: '0px',
        threshold: 0.15 
    };

    const observer = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('revealed');
                observer.unobserve(entry.target); 
            }
        });
    }, observerOptions);

    if (skillsSection) {
        observer.observe(skillsSection);
    }
});

const toggleBtn = document.getElementById("toggleSkills");
const skillsContent = document.getElementById("skillsContent");

toggleBtn.addEventListener("click", () => {

    skillsContent.classList.toggle("active");

    if(skillsContent.classList.contains("active")){
        toggleBtn.innerHTML = "Hide My Tech Stack ▲";

        skillsContent.scrollIntoView({
            behavior:"smooth",
            block:"start"
        });

    }else{
        toggleBtn.innerHTML = "View My Tech Stack ▼";
    }

});
const toggle = document.getElementById("bot-toggle");
const windowBox = document.getElementById("bot-window");
const closeBtn = document.getElementById("bot-close");
const minimizeBtn = document.getElementById("bot-minimize");
const userInput = document.getElementById("user-input");
const suggestionChips = document.querySelectorAll(".suggestion-chip");

function openBot() {
    windowBox.style.display = "flex";
    windowBox.setAttribute("aria-hidden", "false");
    requestAnimationFrame(() => windowBox.classList.add("open"));
}
function closeBot() {
    windowBox.classList.remove("open");
    windowBox.setAttribute("aria-hidden", "true");
    setTimeout(() => { windowBox.style.display = "none"; }, 200);
}
function minimizeBot() {
    if (!windowBox.classList.contains("open")) return;
    windowBox.classList.remove("open");
    windowBox.setAttribute("aria-hidden", "true");
    setTimeout(() => { windowBox.style.display = "none"; }, 200);
}

toggle.onclick = () => {
    windowBox.classList.contains("open") ? closeBot() : openBot();
};
closeBtn.onclick = closeBot;
minimizeBtn.onclick = minimizeBot;

suggestionChips.forEach(chip => {
    chip.addEventListener("click", () => {
        userInput.value = chip.textContent.trim();
        userInput.dispatchEvent(new Event("input", { bubbles: true }));
        userInput.focus();
    });
});

userInput.addEventListener("input", () => {
    userInput.style.height = "auto";
    userInput.style.height = Math.min(userInput.scrollHeight, 100) + "px";
});


userInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        document.getElementById("send-btn").click();
    }
});
function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function formatBotText(text) {
    // Keep the response readable even if a model returns Markdown intended for
    // a document rather than a compact chat message.
    const cleaned = String(text)
        .replace(/\r\n?/g, "\n")
        .replace(/[-\u2014_]{3,}(?:\s*\|\s*[-\u2014_]{3,})+/g, "")
        .replace(/(?:^|\n)[-\u2014_]{4,}(?=\n|$)/g, "")
        .replace(/([^\n])\s+(#{1,3}\s+)/g, "$1\n\n$2")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

    const formatInline = (value) => {
        const escaped = escapeHtml(value);
        const withCode = escaped.replace(/`([^`]+)`/g, '<code>$1</code>');
        const withBold = withCode.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        const withItalic = withBold.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
        return makeLinksClickable(withItalic);
    };

    const blocks = [];
    let listItems = [];
    let listType = "ul";
    const flushList = () => {
        if (!listItems.length) return;
        blocks.push(`<${listType}>${listItems.map(item => `<li>${formatInline(item)}</li>`).join("")}</${listType}>`);
        listItems = [];
    };

    cleaned.split("\n").forEach((rawLine) => {
        const line = rawLine.trim();
        if (!line) {
            flushList();
            return;
        }

        const heading = line.match(/^#{1,3}\s+(.+)$/);
        const bullet = line.match(/^[-*\u2022]\s+(.+)$/);
        const ordered = line.match(/^\d+[.)]\s+(.+)$/);

        if (heading) {
            flushList();
            blocks.push(`<h3>${formatInline(heading[1].replace(/\s*\|\s*/g, " / "))}</h3>`);
        } else if (bullet || ordered) {
            const nextType = ordered ? "ol" : "ul";
            if (listItems.length && listType !== nextType) flushList();
            listType = nextType;
            listItems.push((bullet || ordered)[1]);
        } else {
            flushList();
            blocks.push(`<p>${formatInline(line)}</p>`);
        }
    });
    flushList();

    return blocks.join("") || "<p>I don't have that information yet.</p>";
}

function makeLinksClickable(text) {
    const urlRegex = /(https?:\/\/[^\s]+)/g;

    return text.replace(urlRegex, (url) => {
        return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
    });
}

function appendMessage(text, sender = "bot") {
    const chatBox = document.getElementById("chat-box");
    const msg = document.createElement("div");

    msg.className = `msg ${sender}`;

    const content = sender === "bot" ? formatBotText(text) : escapeHtml(text);

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    bubble.innerHTML = `<span class="message-copy">${content}</span>`;

    if (sender === "bot") {
        const canvas = document.createElement("canvas");
        canvas.className = "msg-canvas";
        bubble.prepend(canvas);

        const ctx = canvas.getContext("2d");
        const renderBubbleCanvas = () => {
            const rect = bubble.getBoundingClientRect();
            const dpr = window.devicePixelRatio || 1;
            canvas.width = Math.max(160, rect.width) * dpr;
            canvas.height = 92 * dpr;
            canvas.style.width = `${Math.max(160, rect.width)}px`;
            canvas.style.height = "92px";
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            const w = rect.width;
            const h = 92;
            const t = performance.now() * 0.001;

            for (let i = 0; i < 18; i++) {
                const x = ((i * 31 + (t * 24)) % (w + 40)) - 20;
                const y = 18 + (i % 5) * 14 + Math.sin(t * 1.6 + i) * 12;
                const radius = 2 + ((i % 3) * 1.2);
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, Math.PI * 2);
                ctx.fillStyle = i % 2 === 0 ? "rgba(255, 214, 102, 0.9)" : "rgba(111, 183, 255, 0.9)";
                ctx.fill();
            }

            ctx.beginPath();
            ctx.moveTo(0, h * 0.8);
            for (let x = 0; x <= w; x += 20) {
                const y = h * 0.72 + Math.sin(x * 0.07 + t * 2.2) * 12;
                ctx.lineTo(x, y);
            }
            ctx.strokeStyle = "rgba(127, 214, 255, 0.42)";
            ctx.lineWidth = 1.1;
            ctx.stroke();
        };

        renderBubbleCanvas();
        window.addEventListener("resize", renderBubbleCanvas, { passive: true });
        bubble._bubbleCanvasRender = renderBubbleCanvas;
    }

    const avatar = document.createElement("span");
    avatar.className = "msg-avatar";
    avatar.textContent = sender === "bot" ? "AI" : "🧑";

    msg.appendChild(avatar);
    msg.appendChild(bubble);
    chatBox.appendChild(msg);
    chatBox.scrollTop = chatBox.scrollHeight;

    if (bubble._bubbleCanvasRender) {
        requestAnimationFrame(() => {
            const animate = () => {
                if (!document.body.contains(bubble)) return;
                bubble._bubbleCanvasRender();
                requestAnimationFrame(animate);
            };
            requestAnimationFrame(animate);
        });
    }
}
const sendBtn = document.getElementById("send-btn");

function updateSendButtonState() {
    const hasText = userInput.value.trim().length > 0;
    sendBtn.disabled = !hasText;
}


userInput.addEventListener("input", () => {
    userInput.style.height = "auto";
    userInput.style.height = Math.min(userInput.scrollHeight, 100) + "px";
    updateSendButtonState();
});


updateSendButtonState();


function resetInputAfterSend() {
    userInput.value = "";
    userInput.style.height = "auto";
    updateSendButtonState();
    userInput.focus();
}

async function sendMessage() {
    const message = userInput.value.trim();

    if (!message) return;

    appendMessage(message, "user");
    resetInputAfterSend();

    try {

        const response = await fetch("/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: message,
                model: document.getElementById("ai-model").value
            })
        });

        const data = await response.json();

        appendMessage(data.reply || "No response", "bot");

    } catch (err) {

        console.error(err);

        appendMessage(
            "⚠ Unable to connect to AyronAI.",
            "bot"
        );

    }
}

sendBtn.addEventListener("click", sendMessage);
(function () {
    const canvas = document.getElementById('footer-bubble-canvas');
    if (!canvas) return;
    if (canvas.parentElement?.classList.contains('studio-footer')) return;
    const ctx = canvas.getContext('2d');
    const wrapper = canvas.parentElement;

    let W, H, dpr;
    let particles = [];
    const mouse = { x: -9999, y: -9999, targetX: -9999, targetY: -9999 };
    const REPEL_RADIUS = 160;
    const COLORS = ['rgba(29,169,192,', 'rgba(127,92,255,', 'rgba(255,255,255,'];

    function resize() {
        const rect = wrapper.getBoundingClientRect();
        W = rect.width;
        H = rect.height;
        dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        initParticles();
    }

   function initParticles() {
    particles = [];
    const spacing = 34;
    const pad = 20;
    const cols = Math.ceil((W - pad * 2) / spacing) + 1;    
    const rows = Math.ceil((H - pad * 2) / spacing) + 1;

    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const x = pad + col * spacing + (row % 2 === 0 ? 0 : spacing / 2);
            const y = pad + row * spacing;

            const sizeRoll = Math.random();
            const r = sizeRoll > 0.94
                ? Math.random() * 5 + 6
                : sizeRoll > 0.75
                    ? Math.random() * 2.5 + 3
                    : Math.random() * 1.5 + 1.5;

            particles.push({
                x, y,
                homeX: x, homeY: y,
                dispX: 0, dispY: 0,
                r: r,
                vx: 0,
                vy: 0,
                color: COLORS[Math.floor(Math.random() * COLORS.length)],
                alpha: Math.random() * 0.25 + 0.12
            });
        }
    }
}

    function frame() {
        ctx.clearRect(0, 0, W, H);

        mouse.x += (mouse.targetX - mouse.x) * 0.35; 
mouse.y += (mouse.targetY - mouse.y) * 0.35;

        particles.forEach(p => {
    const dx = p.homeX - mouse.x;
            const dy = p.homeY - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            let targetDispX = 0;
            let targetDispY = 0;

            if (dist < REPEL_RADIUS) {
                const force = Math.pow(1 - dist / REPEL_RADIUS, 2);
                const angle = Math.atan2(dy, dx);
                const push = force * (REPEL_RADIUS * 0.55 + p.r * 1.5);
                targetDispX = Math.cos(angle) * push;
                targetDispY = Math.sin(angle) * push;
            }

            p.dispX += (targetDispX - p.dispX) * 0.35; 
p.dispY += (targetDispY - p.dispY) * 0.35; 

            const drawX = p.homeX + p.dispX;
            const drawY = p.homeY + p.dispY;

            ctx.beginPath();
            ctx.arc(drawX, drawY, p.r, 0, Math.PI * 2);
            ctx.fillStyle = p.color + p.alpha + ')';
            ctx.fill();
        });

        requestAnimationFrame(frame);
    }

    wrapper.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouse.targetX = e.clientX - rect.left;
        mouse.targetY = e.clientY - rect.top;
    });

    wrapper.addEventListener('mouseleave', () => {
        mouse.targetX = -9999;
        mouse.targetY = -9999;
    });

    window.addEventListener('resize', resize);

    resize();
    requestAnimationFrame(frame);
})();
(function () {
    const canvas = document.getElementById('projects-bubble-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const wrapper = canvas.parentElement;

    const BUFFER = 100;
    let W, H, dpr;
    let particles = [];
    const mouse = { x: -9999, y: -9999, targetX: -9999, targetY: -9999 };
    const REPEL_RADIUS = 170;

    function resize() {
        const rect = wrapper.getBoundingClientRect();
        W = rect.width + BUFFER * 2;
        H = rect.height + BUFFER * 2;
        dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        initParticles(rect.width, rect.height);
    }

    function initParticles(baseW, baseH) {
        particles = [];
        const spacing = 34;
        const cols = Math.ceil(baseW / spacing) + 1;
        const rows = Math.ceil(baseH / spacing) + 1;

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const x = BUFFER + col * spacing + (row % 2 === 0 ? 0 : spacing / 2);
                const y = BUFFER + row * spacing;

                const sizeRoll = Math.random();
                const r = sizeRoll > 0.9
                    ? Math.random() * 2 + 3
                    : Math.random() * 1.3 + 1.3;

                particles.push({
                    x, y,
                    homeX: x, homeY: y,
                    dispX: 0, dispY: 0,
                    r: r,
                    alpha: Math.random() * 0.3 + 0.15
                });
            }
        }
    }

    function frame() {
        ctx.clearRect(0, 0, W, H);
        mouse.x += (mouse.targetX - mouse.x) * 0.35;
        mouse.y += (mouse.targetY - mouse.y) * 0.35;

        particles.forEach(p => {
            const dx = p.homeX - mouse.x;
            const dy = p.homeY - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            let tx = 0, ty = 0;

            if (dist < REPEL_RADIUS) {
                const force = Math.pow(1 - dist / REPEL_RADIUS, 2);
                const angle = Math.atan2(dy, dx);
                const push = force * (REPEL_RADIUS * 0.6 + p.r * 2);
                tx = Math.cos(angle) * push;
                ty = Math.sin(angle) * push;
            }

            p.dispX += (tx - p.dispX) * 0.35;   // was 0.35
            p.dispY += (ty - p.dispY) * 0.35; 

            ctx.beginPath();
            ctx.arc(p.homeX + p.dispX, p.homeY + p.dispY, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
            ctx.fill();
        });

        requestAnimationFrame(frame);
    }

    wrapper.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouse.targetX = e.clientX - rect.left;
        mouse.targetY = e.clientY - rect.top;
    });
    wrapper.addEventListener('mouseleave', () => {
        mouse.targetX = -9999;
        mouse.targetY = -9999;
    });

    window.addEventListener('resize', resize);
    resize();
    requestAnimationFrame(frame);
})();

(function () {
    const scrollSection = document.getElementById('carousel3dScroll');
    const stage = document.getElementById('carousel3d');
    if (!scrollSection || !stage) return;

    const cards = Array.from(stage.querySelectorAll('.carousel-3d-card'));
    const prevBtn = document.getElementById('carousel3dPrev');
    const nextBtn = document.getElementById('carousel3dNext');
    const dotsWrap = document.getElementById('carousel3dDots');
    const projectLinksTrack = document.querySelector('.project-links-track');
    const projectLinks = Array.from(document.querySelectorAll('[data-project-link]'));
    const carouselWrapper = stage.parentElement;
    const projectCounter = document.getElementById('projectCounterCurrent');
    const total = cards.length;
    const mobileCarousel = window.matchMedia('(max-width: 700px)');

    function moveMotionColor(event) {
        const rect = carouselWrapper.getBoundingClientRect();
        const x = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
        const y = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
        carouselWrapper.style.setProperty('--motion-cursor-x', `${x}%`);
        carouselWrapper.style.setProperty('--motion-cursor-y', `${y}%`);
    }

    carouselWrapper.addEventListener('pointermove', moveMotionColor, { passive: true });
    carouselWrapper.addEventListener('pointerleave', () => {
        carouselWrapper.style.removeProperty('--motion-cursor-x');
        carouselWrapper.style.removeProperty('--motion-cursor-y');
    });

    cards.forEach((_, i) => {
        const dot = document.createElement('span');
        dot.addEventListener('click', () => scrollToIndex(i));
        dotsWrap.appendChild(dot);
    });
    const dots = Array.from(dotsWrap.children);

    let activeFloat = 0;
    let visualFloat = 0;
    let layoutFrame = null;
    let ticking = false;
    let dragStartX = null;
    let dragStartY = 0;
    let dragStartScrollY = 0;
    let isHorizontalDrag = false;
    let suppressClick = false;
    const angleStep = 360 / total;

    function layout(pos) {
        stage.style.transform = `rotateY(${-pos * angleStep}deg)`;
        const motionProgress = Math.max(0, Math.min(1, pos / Math.max(1, total - 1)));
        carouselWrapper.style.setProperty('--motion-progress', motionProgress.toFixed(4));
        carouselWrapper.style.setProperty('--motion-word-left', `${(0.5 - motionProgress) * 28}vw`);
        carouselWrapper.style.setProperty('--motion-word-right', `${(motionProgress - 0.5) * 28}vw`);
        carouselWrapper.style.setProperty('--motion-word-opacity', `${0.55 + motionProgress * 0.45}`);
        carouselWrapper.style.setProperty('--motion-frame-scale', `${0.8 + motionProgress * 0.38}`);
        carouselWrapper.style.setProperty('--motion-frame-rotate', `${-12 + motionProgress * 54}deg`);
        carouselWrapper.style.setProperty('--motion-orbit-one-rotate', `${24 + motionProgress * 155}deg`);
        carouselWrapper.style.setProperty('--motion-orbit-one-scale', `${0.92 + motionProgress * 0.12}`);
        carouselWrapper.style.setProperty('--motion-orbit-two-rotate', `${-45 - motionProgress * 115}deg`);
        carouselWrapper.style.setProperty('--motion-orbit-two-scale', `${1.08 - motionProgress * 0.14}`);
        carouselWrapper.style.setProperty('--motion-line-position', `${motionProgress * 135}%`);
        cards.forEach((card, i) => {
            const rawOffset = i - pos;
            const offset = ((rawOffset + total / 2) % total + total) % total - total / 2;
            const absOffset = Math.abs(offset);
            card.style.transform = `translateY(-50%) rotateY(${i * angleStep}deg) translateZ(var(--carousel-radius))`;
            card.style.opacity = Math.max(0.42, 1 - absOffset * 0.18);
            card.style.zIndex = Math.round(100 - absOffset * 10);
            card.style.filter = `brightness(${Math.max(0.58, 1 - absOffset * 0.12)})`;
            card.style.pointerEvents = absOffset < 0.5 ? 'auto' : 'none';
            card.style.setProperty('--project-parallax', `${-offset * 24}px`);
            card.classList.toggle('is-active', absOffset < 0.5);
        });

        const nearest = ((Math.round(pos) % total) + total) % total;
        if (projectCounter) projectCounter.textContent = String(nearest + 1).padStart(2, '0');
        const linkStep = projectLinksTrack.clientWidth / (total + 1);
        dots.forEach((d, i) => d.classList.toggle('active', i === nearest));
        projectLinks.forEach(link => {
            const index = Number(link.dataset.projectLink);
            const rawOffset = index - pos;
            const offset = ((rawOffset + total / 2) % total + total) % total - total / 2;
            const absOffset = Math.abs(offset);
            link.style.transform = mobileCarousel.matches
                ? `translateY(${offset * 2}px) scale(${1 - absOffset * 0.025})`
                : `translate(-50%, -50%) translateX(${offset * linkStep}px) translateZ(${-absOffset * 18}px) rotateY(${-offset * 9}deg)`;
            link.style.opacity = Math.max(0.42, 1 - absOffset * 0.18);
            link.style.zIndex = Math.round(100 - absOffset * 10);
            link.style.filter = `brightness(${Math.max(0.58, 1 - absOffset * 0.12)})`;
            const isActive = index === nearest;
            link.classList.toggle('active', isActive);
            // Link cards overlap while the carousel rotates. Only let the
            // centered project's link receive pointer or keyboard input.
            link.style.pointerEvents = isActive ? 'auto' : 'none';
            link.tabIndex = isActive ? 0 : -1;
            link.setAttribute('aria-hidden', String(!isActive));
        });
    }

    function animateLayout() {
        const distance = activeFloat - visualFloat;

        if (Math.abs(distance) < 0.001) {
            visualFloat = activeFloat;
            layout(visualFloat);
            layoutFrame = null;
            return;
        }

        // Ease the carousel toward the scroll position instead of snapping
        // its rotation on every scroll event.
        visualFloat += distance * 0.14;
        layout(visualFloat);
        layoutFrame = requestAnimationFrame(animateLayout);
    }

    function requestLayout() {
        if (layoutFrame === null) {
            layoutFrame = requestAnimationFrame(animateLayout);
        }
    }

    function updateFromScroll() {
        const rect = scrollSection.getBoundingClientRect();
        const scrollableDist = scrollSection.offsetHeight - window.innerHeight;
        const scrolled = -rect.top;
        let progress = scrollableDist > 0 ? scrolled / scrollableDist : 0;
        progress = Math.max(0, Math.min(1, progress));

        activeFloat = progress * (total - 1);
        requestLayout();

        if (mobileCarousel.matches) {
            if (rect.top <= 0 && rect.bottom >= window.innerHeight) {
                carouselWrapper.style.position = 'fixed';
                carouselWrapper.style.top = '0';
                carouselWrapper.style.left = `${scrollSection.getBoundingClientRect().left}px`;
                carouselWrapper.style.width = `${scrollSection.getBoundingClientRect().width}px`;
                carouselWrapper.style.zIndex = '10';
            } else if (rect.top > 0) {
                carouselWrapper.style.position = 'relative';
                carouselWrapper.style.top = '';
                carouselWrapper.style.left = '';
                carouselWrapper.style.width = '';
                carouselWrapper.style.zIndex = '';
            } else {
                carouselWrapper.style.position = 'absolute';
                carouselWrapper.style.top = 'auto';
                carouselWrapper.style.left = '0';
                carouselWrapper.style.bottom = '0';
                carouselWrapper.style.width = '100%';
                carouselWrapper.style.zIndex = '10';
            }
        }

        ticking = false;
    }

    window.addEventListener('scroll', () => {
        if (!ticking) {
            requestAnimationFrame(updateFromScroll);
            ticking = true;
        }
    }, { passive: true });

    window.addEventListener('resize', updateFromScroll);
    mobileCarousel.addEventListener('change', updateFromScroll);

    function scrollToIndex(index) {
        const scrollableDist = scrollSection.offsetHeight - window.innerHeight;
        const targetProgress = index / (total - 1);
        const sectionTop = scrollSection.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({
            top: sectionTop + targetProgress * scrollableDist,
            behavior: 'smooth'
        });
    }

    cards.forEach((card, i) => {
        card.addEventListener('click', () => {
            if (suppressClick) {
                suppressClick = false;
                return;
            }
            const nearest = Math.round(activeFloat);
            if (i !== nearest) scrollToIndex(i);
        });
    });

    stage.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || event.target.closest('a, button')) return;
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        dragStartScrollY = window.scrollY;
        isHorizontalDrag = false;
        stage.setPointerCapture(event.pointerId);
    });

    stage.addEventListener('pointermove', (event) => {
        if (dragStartX === null) return;
        const dragDistance = dragStartX - event.clientX;
        if (!isHorizontalDrag && Math.abs(dragDistance) > 10 && Math.abs(dragDistance) > Math.abs(dragStartY - event.clientY)) {
            isHorizontalDrag = true;
            stage.classList.add('is-dragging');
        }
        if (!isHorizontalDrag) return;
        const scrollableDist = scrollSection.offsetHeight - window.innerHeight;
        const scrollPerProject = scrollableDist / Math.max(1, total - 1);
        window.scrollTo({
            top: dragStartScrollY + dragDistance * scrollPerProject / 260,
            left: window.scrollX,
            behavior: 'auto'
        });
    });

    function finishDrag() {
        if (dragStartX === null) return;
        dragStartX = null;
        stage.classList.remove('is-dragging');
        if (!isHorizontalDrag) return;
        suppressClick = true;
        isHorizontalDrag = false;
        updateFromScroll();
        scrollToIndex(Math.max(0, Math.min(total - 1, Math.round(activeFloat))));
    }

    stage.addEventListener('pointerup', finishDrag);
    stage.addEventListener('pointercancel', () => {
        dragStartX = null;
        isHorizontalDrag = false;
        stage.classList.remove('is-dragging');
    });

    prevBtn.addEventListener('click', () => scrollToIndex(Math.max(0, Math.round(activeFloat) - 1)));
    nextBtn.addEventListener('click', () => scrollToIndex(Math.min(total - 1, Math.round(activeFloat) + 1)));

    window.addEventListener('keydown', (e) => {
        const rect = scrollSection.getBoundingClientRect();
        const inView = rect.top < window.innerHeight && rect.bottom > 0;
        if (!inView) return;
        if (e.key === 'ArrowLeft') scrollToIndex(Math.max(0, Math.round(activeFloat) - 1));
        if (e.key === 'ArrowRight') scrollToIndex(Math.min(total - 1, Math.round(activeFloat) + 1));
    });

    updateFromScroll();
})();

class CardAurora {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.running = false;
        this.blobs = [
            { x: 0.25, y: 0.3, r: 0.55, dx: 0.00018, dy: 0.00013, hue: 'rgba(0,247,255,' },
            { x: 0.75, y: 0.65, r: 0.5,  dx: -0.00015, dy: 0.0002,  hue: 'rgba(138,43,226,' },
            { x: 0.5,  y: 0.85, r: 0.4,  dx: 0.0001,   dy: -0.00016, hue: 'rgba(255,255,255,' }
        ];
        this.t = 0;
        this.resize();
    }

    resize() {
        const rect = this.canvas.parentElement.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        this.W = rect.width;
        this.H = rect.height;
        this.canvas.width = this.W * dpr;
        this.canvas.height = this.H * dpr;
        this.canvas.style.width = this.W + 'px';
        this.canvas.style.height = this.H + 'px';
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    draw() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.W, this.H);
        ctx.fillStyle = '#0d0d0d';
        ctx.fillRect(0, 0, this.W, this.H);

        this.blobs.forEach(b => {
            b.x += Math.sin(this.t * b.dx * 500) * 0.0006;
            b.y += Math.cos(this.t * b.dy * 500) * 0.0006;
            const cx = b.x * this.W;
            const cy = b.y * this.H;
            const r = b.r * Math.max(this.W, this.H);

            const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
            grad.addColorStop(0, b.hue + '0.22)');
            grad.addColorStop(1, b.hue + '0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
        });


        ctx.globalAlpha = 0.035;
        for (let i = 0; i < 60; i++) {
            const x = Math.random() * this.W;
            const y = Math.random() * this.H;
            ctx.fillStyle = '#fff';
            ctx.fillRect(x, y, 1, 1);
        }
        ctx.globalAlpha = 1;

        this.t++;
    }

    loop() {
        if (!this.running) return;
        this.draw();
        requestAnimationFrame(() => this.loop());
    }

    start() {
        if (this.running) return;
        this.running = true;
        this.resize();
        this.loop();
    }

    stop() {
        this.running = false;
    }
}
(function () {
    const cards = document.querySelectorAll('.carousel-3d-card');
    const auroraMap = new WeakMap();

    cards.forEach(card => {
        const canvas = card.querySelector('.card-aurora');
        if (canvas) auroraMap.set(card, new CardAurora(canvas));
    });

    window.addEventListener('resize', () => {
        cards.forEach(card => {
            const aurora = auroraMap.get(card);
            if (aurora) aurora.resize();
        });
    });

    const auroraObserver = new MutationObserver(() => {
        cards.forEach(card => {
            const aurora = auroraMap.get(card);
            if (!aurora) return;
            card.classList.contains('is-active') ? aurora.start() : aurora.stop();
        });
    });
    cards.forEach(card => auroraObserver.observe(card, { attributes: true, attributeFilter: ['class'] }));
})();

(function () {
    const frame    = document.getElementById('portrait-frame');
    const robotImg = document.getElementById('portraitRobot');
    if (!frame || !robotImg) return;

    if (window.matchMedia('(max-width: 900px)').matches) return;

    const TORCH_RADIUS = 60; 

    let autoRafId = null;
    let isHovering = false;
    let resumeTimeout = null;

    function setSpot(x, y) {
        robotImg.style.clipPath = `circle(${TORCH_RADIUS}px at ${x}px ${y}px)`;
    }


    function startAutoAnimation() {
        if (autoRafId) return;

        const rect = frame.getBoundingClientRect();
        const w = rect.width;
        const h = rect.height;
        const pad = TORCH_RADIUS * 0.6;

        const rows = 3;             
        const rowHeight = (h - pad * 2) / (rows - 1 || 1);
        const cycleMs = 5200;       

        const start = performance.now();

        function frameLoop(now) {
            if (!autoRafId) return; 
            const elapsed = (now - start) % cycleMs;
            const t = elapsed / cycleMs;

            const rowProgress = t * rows;
            const row = Math.floor(rowProgress);
            const rowT = rowProgress - row;


            const goingRight = row % 2 === 0;
            const xT = goingRight ? rowT : 1 - rowT;

            const x = pad + xT * (w - pad * 2);
            const y = pad + Math.min(row, rows - 1) * rowHeight;

            setSpot(x, y);
            autoRafId = requestAnimationFrame(frameLoop);
        }

        autoRafId = requestAnimationFrame(frameLoop);
    }

    function stopAutoAnimation() {
        if (autoRafId) {
            cancelAnimationFrame(autoRafId);
            autoRafId = null;
        }
    }


    frame.addEventListener('mouseenter', () => {
        isHovering = true;
        clearTimeout(resumeTimeout);
        stopAutoAnimation();
    });

    frame.addEventListener('mousemove', (e) => {
        const rect = frame.getBoundingClientRect();
        setSpot(e.clientX - rect.left, e.clientY - rect.top);
    });

    frame.addEventListener('mouseleave', () => {
        isHovering = false;
        setSpot(-999, -999);
       
        resumeTimeout = setTimeout(() => {
            if (!isHovering) startAutoAnimation();
        }, 1200);
    });

  
    startAutoAnimation();
})();(function () {
    const canvas = document.getElementById('leetcode-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const wrapper = canvas.parentElement;

    const BUFFER = 80;
    let W, H, dpr;
    let particles = [];
    const mouse = { x: -9999, y: -9999, targetX: -9999, targetY: -9999 };
    const REPEL_RADIUS = 140;

    function resize() {
        const rect = wrapper.getBoundingClientRect();
        W = rect.width + BUFFER * 2;
        H = rect.height + BUFFER * 2;
        dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        initParticles(rect.width, rect.height);
    }

    function initParticles(baseW, baseH) {
        particles = [];
        const spacing = 32;
        const cols = Math.ceil(baseW / spacing) + 1;
        const rows = Math.ceil(baseH / spacing) + 1;

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const x = BUFFER + col * spacing + (row % 2 === 0 ? 0 : spacing / 2);
                const y = BUFFER + row * spacing;

                const sizeRoll = Math.random();
                let r;
                if (sizeRoll > 0.96)      r = Math.random() * 4 + 7;
                else if (sizeRoll > 0.82) r = Math.random() * 2 + 4;
                else if (sizeRoll > 0.5)  r = Math.random() * 1.5 + 2.4;
                else                      r = Math.random() * 1.2 + 1.3;

                particles.push({
                    x, y, homeX: x, homeY: y,
                    dispX: 0, dispY: 0,
                    r: r,
                    alpha: Math.random() * 0.25 + 0.15
                });
            }
        }
    }

    function frame() {
        ctx.clearRect(0, 0, W, H);
        mouse.x += (mouse.targetX - mouse.x) * 0.35;
        mouse.y += (mouse.targetY - mouse.y) * 0.35;

        particles.forEach(p => {
            const dx = p.homeX - mouse.x;
            const dy = p.homeY - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            let tx = 0, ty = 0;

            if (dist < REPEL_RADIUS) {
                const force = Math.pow(1 - dist / REPEL_RADIUS, 2);
                const angle = Math.atan2(dy, dx);
                const push = force * (REPEL_RADIUS * 0.75 + p.r * 2.2);
                tx = Math.cos(angle) * push;
                ty = Math.sin(angle) * push;
            }

            p.dispX += (tx - p.dispX) * 0.35;
            p.dispY += (ty - p.dispY) * 0.35;

            ctx.beginPath();
            ctx.arc(p.homeX + p.dispX, p.homeY + p.dispY, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
            ctx.fill();
        });

        requestAnimationFrame(frame);
    }

    wrapper.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouse.targetX = e.clientX - rect.left;
        mouse.targetY = e.clientY - rect.top;
    });
    wrapper.addEventListener('mouseleave', () => {
        mouse.targetX = -9999;
        mouse.targetY = -9999;
    });

    window.addEventListener('resize', resize);
    resize();
    requestAnimationFrame(frame);
})();

(function () {
    const canvas = document.getElementById('internship-canvas');
    const section = document.getElementById('internship');
    if (!canvas || !section) return;

    const ctx = canvas.getContext('2d');
    const isMobile = window.innerWidth < 600;
    let W, H, dpr, particles = [];
    let rafId = null;
    let start = null;
    let hasPlayed = false;
    let fontReady = false;
    let pendingPlay = false;

    function resize() {
        const rect = section.getBoundingClientRect();
        W = rect.width;
        H = rect.height;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }


    function getTextPoints(text, gap) {
        const off = document.createElement('canvas');
        off.width = Math.max(1, Math.round(W));
        off.height = Math.max(1, Math.round(H));
        const octx = off.getContext('2d');

        let fontSize = Math.min(W / 5.5, H * 0.55);
        const maxWidth = W * 0.92;

        for (let i = 0; i < 20; i++) {
            octx.font = `700 ${fontSize}px Orbitron, sans-serif`;
            const w = octx.measureText(text).width;
            if (w <= maxWidth || fontSize < 10) break;
            fontSize *= (maxWidth / w) * 0.98;
        }

        octx.clearRect(0, 0, off.width, off.height);
        octx.fillStyle = '#fff';
        octx.font = `700 ${fontSize}px Orbitron, sans-serif`;
        octx.textAlign = 'center';
        octx.textBaseline = 'middle';
        octx.fillText(text, off.width / 2, off.height / 2);

        const data = octx.getImageData(0, 0, off.width, off.height).data;
        const points = [];
        for (let y = 0; y < off.height; y += gap) {
            for (let x = 0; x < off.width; x += gap) {
                if (data[(y * off.width + x) * 4 + 3] > 128) points.push({ x, y });
            }
        }
        return points;
    }

    const FORM_MS        = 1000;
    const BASE_DELAY     = 30;
    const DIST_FACTOR    = isMobile ? 0.35 : 0.45;
    const MAX_RAND_DELAY = isMobile ? 80 : 130;

    function initParticles() {
        const gap = isMobile ? 4 : 3;
        const points = getTextPoints('EXPERIENCE', gap);

        const cx = W / 2, cy = H / 2;
        particles = points.map(p => {
            const angle = Math.random() * Math.PI * 2;
            const dist  = Math.max(W, H) * (0.4 + Math.random() * 0.3);
            const distFromCenter = Math.hypot(p.x - cx, p.y - cy);
            return {
                x: cx + Math.cos(angle) * dist,
                y: cy + Math.sin(angle) * dist,
                tx: p.x, ty: p.y,
                r: Math.random() * 1.2 + 0.9,
                delay: BASE_DELAY + distFromCenter * DIST_FACTOR + Math.random() * MAX_RAND_DELAY
            };
        });
    }

    function easeOutQuint(t) { return 1 - Math.pow(1 - t, 5); }

    function drawParticleAt(x, y, r, glow) {
        ctx.beginPath();
        ctx.arc(x, y, r * 1.8, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(29,169,192,${glow * 0.22})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(230,245,255,${glow})`;
        ctx.fill();
    }

    function drawStatic() {
        ctx.clearRect(0, 0, W, H);
        particles.forEach(p => drawParticleAt(p.tx, p.ty, p.r, 1));
    }

    function animate(ts) {
        if (!start) start = ts;
        const elapsed = ts - start;
        ctx.clearRect(0, 0, W, H);

        let allDone = true;
        particles.forEach(p => {
            const localT = (elapsed - p.delay) / FORM_MS;
            const t = Math.max(0, Math.min(1, localT));
            if (t < 1) allDone = false;
            const eased = easeOutQuint(t);
            const x = p.x + (p.tx - p.x) * eased;
            const y = p.y + (p.ty - p.y) * eased;
            const glow = 0.4 + eased * 0.6;
            drawParticleAt(x, y, p.r, glow);
        });

        if (!allDone) {
            rafId = requestAnimationFrame(animate);
        } else {
            rafId = null;
            hasPlayed = true;
        }
    }

    function playIntro() {
        if (hasPlayed || rafId) return;
        resize();
        initParticles();
        if (!particles.length) return;
        start = null;
        rafId = requestAnimationFrame(animate);
    }

    function tryPlay() {
        if (fontReady) playIntro();
        else pendingPlay = true;
    }

    function isInView() {
        const rect = section.getBoundingClientRect();
        return rect.top < window.innerHeight * 0.9 && rect.bottom > window.innerHeight * 0.1;
    }

    if (document.fonts && document.fonts.ready) {
        document.fonts.load('700 100px Orbitron').then(() => {
            fontReady = true;
            if (pendingPlay) playIntro();
        }).catch(() => {
            fontReady = true;
            if (pendingPlay) playIntro();
        });
        setTimeout(() => {
            if (!fontReady) { fontReady = true; if (pendingPlay) playIntro(); }
        }, 800);
    } else {
        fontReady = true;
    }

    window.addEventListener('resize', () => {
        if (hasPlayed) {
            resize();
            initParticles();
            drawStatic();
        } else if (rafId) {
            resize();
        }
    });

    
    let ticking = false;
    function onScroll() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
            if (!hasPlayed && isInView()) tryPlay();
            ticking = false;
        });
    }
    window.addEventListener('scroll', onScroll, { passive: true });

    const io = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) tryPlay();
        });
    }, { threshold: 0.05 });
    io.observe(section);

    
    onScroll();
})();
(function initPortfolioCube(){
    const section = document.getElementById('portfolio-cube-section');
    const cube = document.getElementById('portfolio-cube');
    const stage = document.getElementById('cube-stage');

    if (!section || !cube || !stage) return;
    const homeParent = stage.parentNode;
    const homeNextSibling = stage.nextSibling;

    const faces = [...section.querySelectorAll('.cube-face')];
    const rotations = [
        { x: 0, y: 0 },
        { x: 0, y: -90 },
        { x: 0, y: -180 },
        { x: 0, y: 90 },
        { x: -90, y: 0 },
        { x: 90, y: 0 }
    ];
    const initialRotation = { x: -16, y: 24 };
    let rotationX = initialRotation.x;
    let rotationY = initialRotation.y;
    let pointer = null;
    let moved = false;
    let revealed = false;
    let docked = false;
    let spyObserver = null;
let clickedFace = null;
    function render() {
        cube.style.setProperty('--cube-rotate-x', `${rotationX}deg`);
        cube.style.setProperty('--cube-rotate-y', `${rotationY}deg`);
    }

    function angularDistance(a, b) {
        return Math.abs((((a - b) % 360) + 540) % 360 - 180);
    }

    function nearestFaceIndex() {
        let bestIndex = 0;
        let bestDistance = Infinity;
        rotations.forEach((candidate, index) => {
            const distance = angularDistance(rotationX, candidate.x) + angularDistance(rotationY, candidate.y);
            if (distance < bestDistance) {
                bestDistance = distance;
                bestIndex = index;
            }
        });
        return bestIndex;
    }

    function snapToFace() {
        const index = nearestFaceIndex();
        rotationX = rotations[index].x;
        rotationY = rotations[index].y;
        render();
        return index;
    }

    function setupScrollSpy() {
        if (spyObserver) spyObserver.disconnect();

        const targets = faces
            .map((face, i) => ({ index: i, rotation: rotations[i], el: document.querySelector(face.getAttribute('href')) }))
            .filter(t => t.el);

        spyObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const t = targets.find(x => x.el === entry.target);
                if (!t) return;
                rotationX = t.rotation.x;
                rotationY = t.rotation.y;
                render();
            });
        }, { threshold: 0.4, rootMargin: '-20% 0px -20% 0px' });

        targets.forEach(t => spyObserver.observe(t.el));
    }

    function dockCube() {
    if (docked) return;
    docked = true;
    document.body.appendChild(stage);
    stage.classList.add('cube-docked');
    setupScrollSpy();
}

    function undockCube() {
        docked = false;
        stage.classList.remove('cube-docked');
        if (spyObserver) { spyObserver.disconnect(); spyObserver = null; }
        if (homeNextSibling) {
            homeParent.insertBefore(stage, homeNextSibling);
        } else {
            homeParent.appendChild(stage);
        }

        section.classList.remove('cube-visible', 'cube-intro-faded', 'cube-ready');
        revealed = false;
        // Restore the same angled Education view shown on a fresh visit.
        rotationX = initialRotation.x;
        rotationY = initialRotation.y;
        render();

        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        revealObserver.observe(section);
    }

 function navigateToFace(face) {
    if (!face) return;
    const targetSelector = face.getAttribute('href');
    const targetEl = targetSelector ? document.querySelector(targetSelector) : null;
    if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}
    stage.addEventListener('click', event => {
    if (!docked) return;
    event.preventDefault();
    undockCube(true);
});

    stage.addEventListener('dragstart', event => event.preventDefault());

    stage.addEventListener('pointerdown', event => {
    if (docked || !revealed) return;
    pointer = { x: event.clientX, y: event.clientY, rotationX, rotationY };
    moved = false;
    clickedFace = event.target.closest('.cube-face'); // NEW
    stage.classList.add('is-dragging');
    cube.classList.add('is-dragging');
    if (stage.setPointerCapture) stage.setPointerCapture(event.pointerId);
});

    stage.addEventListener('pointermove', event => {
        if (!pointer || docked) return;
        const dx = event.clientX - pointer.x;
        const dy = event.clientY - pointer.y;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
        rotationY = pointer.rotationY + dx * .32;
        rotationX = Math.max(-115, Math.min(115, pointer.rotationX - dy * .32));
        render();
    });

    function finishDrag() {
    if (!pointer || docked) { pointer = null; return; }
    const wasMoved = moved;
    pointer = null;
    stage.classList.remove('is-dragging');
    cube.classList.remove('is-dragging');

    if (!wasMoved && clickedFace) {
        const clickedIndex = faces.indexOf(clickedFace);
        if (clickedIndex !== -1) {
            rotationX = rotations[clickedIndex].x;
            rotationY = rotations[clickedIndex].y;
            render();
            navigateToFace(faces[clickedIndex]);
            clickedFace = null;
            return;
        }
    }

    const index = snapToFace();
    if (!wasMoved) {
        navigateToFace(faces[index]);
    }
    clickedFace = null;
}

    stage.addEventListener('pointerup', finishDrag);
    stage.addEventListener('pointercancel', finishDrag);

    faces.forEach(face => {
        face.addEventListener('click', event => {
            if (docked) { event.preventDefault(); return; } 
            if (event.detail === 0) {
                navigateToFace(face); 
                return;
            }
            event.preventDefault(); 
        });
    });

const cubeVisibilityObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
        const scrolledPastTop = entry.boundingClientRect.top < 0;

        if (entry.isIntersecting && entry.intersectionRatio > 0.3) {
            
            if (docked) undockCube(false);
            if (!revealed) {
                revealed = true;
                section.classList.add('cube-visible', 'cube-ready');
                setTimeout(() => section.classList.add('cube-intro-faded'), 900);
            }
        } else if (!entry.isIntersecting && scrolledPastTop && revealed) {
            
            if (!docked) dockCube();
        }
    });
}, { threshold: [0, 0.3, 0.6] });

cubeVisibilityObserver.observe(section);
})();   

(function () {
    const rig = document.getElementById('laptopRig');
    const wrap = document.getElementById('laptopStageWrap');
    const stage = document.getElementById('laptopStage');
    const showcase = document.getElementById('laptop-showcase');
    const rotateControl = document.getElementById('laptopRotateControl');
    if (!rig || !wrap || !stage) return;
    let yaw = 180, pitch = 13;
    let dragging = false, rotating = false, lastX = 0, lastY = 0, velYaw = 0;

    function applyRig() { rig.style.transform = `rotateX(${pitch}deg) rotateY(${yaw}deg)`; }
    applyRig();

    function down(x, y) {
        if (rotating) return;
        dragging = true;
        lastX = x;
        lastY = y;
        velYaw = 0;
        stage.classList.add('dragging');
    }
    function move(x, y) {
        if (!dragging) return;
        const dx = x - lastX, dy = y - lastY;
        lastX = x; lastY = y;
        yaw += dx * 0.35;
        pitch = Math.max(4, Math.min(45, pitch - dy * 0.25));
        velYaw = dx * 0.35;
        applyRig();
    }
    function up() { dragging = false; stage.classList.remove('dragging'); }

    if (rotateControl) {
        rotateControl.addEventListener('click', () => {
            if (rotating) return;
            rotating = true;
            dragging = false;
            velYaw = 0;
            stage.classList.remove('dragging');
            rotateControl.disabled = true;

            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            rig.style.transition = reduceMotion ? 'none' : 'transform 2.8s cubic-bezier(.33, 1, .68, 1)';
            yaw += 360;
            applyRig();

            let rotationTimeout;
            function finishRotation() {
                if (!rotating) return;
                rotating = false;
                clearTimeout(rotationTimeout);
                rig.removeEventListener('transitionend', onTransitionEnd);
                yaw = ((yaw % 360) + 360) % 360;
                rig.style.transition = '';
                applyRig();
                rotateControl.disabled = false;
            }
            function onTransitionEnd(event) {
                if (event.target === rig && event.propertyName === 'transform') finishRotation();
            }

            if (reduceMotion) {
                finishRotation();
            } else {
                rig.addEventListener('transitionend', onTransitionEnd);
                rotationTimeout = window.setTimeout(finishRotation, 3200);
            }
        });
    }

    stage.addEventListener('mousedown', e => down(e.clientX, e.clientY));
    window.addEventListener('mousemove', e => move(e.clientX, e.clientY));
    window.addEventListener('mouseup', up);
    stage.addEventListener('touchstart', e => { const t = e.touches[0]; down(t.clientX, t.clientY); }, { passive: true });
    window.addEventListener('touchmove', e => { if (!dragging) return; const t = e.touches[0]; move(t.clientX, t.clientY); }, { passive: true });
    window.addEventListener('touchend', up);

    (function idleLoop() {
        if (!dragging && Math.abs(velYaw) > 0.01) { yaw += velYaw; velYaw *= 0.94; applyRig(); }
        requestAnimationFrame(idleLoop);
    })();

function resizeStage() {
    if (!showcase) return;
    const padding = window.innerWidth <= 600 ? 16 : 40;
    const available = showcase.clientWidth - padding;
    const availableHeight = showcase.clientHeight - 32;
    const maxScale = window.innerWidth <= 600 ? 0.4 : 1;
    const scale = Math.max(0.32, Math.min(maxScale, available / 760, availableHeight / 640));
    wrap.style.setProperty('--laptop-scale', scale);
}
window.addEventListener('resize', resizeStage);
resizeStage();
window.addEventListener('load', resizeStage);

    const character = document.getElementById('deskCharacter');
    const pupils = character ? character.querySelectorAll('.character-pupil') : [];
    if (character && pupils.length) {
        let eyeFrame = 0;
        let pointerX = 0;
        let pointerY = 0;

        function updateCharacterEyes() {
            eyeFrame = 0;
            const bounds = character.getBoundingClientRect();
            const deltaX = pointerX - (bounds.left + bounds.width / 2);
            const deltaY = pointerY - (bounds.top + bounds.height * 0.39);
            const distance = Math.hypot(deltaX, deltaY);
            const travel = Math.min(3.5, distance);
            const x = distance ? deltaX / distance * travel : 0;
            const y = distance ? deltaY / distance * travel : 0;

            pupils.forEach(pupil => {
                pupil.style.transform = `translate(${x}px, ${y}px)`;
            });
        }

        function queueEyeUpdate(event) {
            pointerX = event.clientX;
            pointerY = event.clientY;
            if (!eyeFrame) eyeFrame = requestAnimationFrame(updateCharacterEyes);
        }

        function resetCharacterEyes() {
            pupils.forEach(pupil => {
                pupil.style.transform = '';
            });
        }

        window.addEventListener('pointermove', queueEyeUpdate, { passive: true });
        window.addEventListener('blur', resetCharacterEyes);
        document.addEventListener('pointerleave', resetCharacterEyes);
    }

    const clockEl = document.getElementById('laptopClock');
    function tick() { if (clockEl) clockEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
    tick(); setInterval(tick, 30000);


    const osWindow = document.getElementById('osWindow');
    const winIcon = document.getElementById('winIcon');
    const winTitle = document.getElementById('winTitle');
    const winAddr = document.getElementById('winAddr');
    const winAddrText = document.getElementById('winAddrText');
    const winBody = document.getElementById('winBody');
    const winMinBtn = document.getElementById('winMinBtn');
    const winCloseBtn = document.getElementById('winCloseBtn');
    const startMenu = document.getElementById('startMenu');
    const startBtn = document.getElementById('startBtn');
    const tbRunning = document.getElementById('tbRunning');
    const shutdownOverlay = document.getElementById('shutdownOverlay');
    const shutdownBtn = document.getElementById('shutdownBtn');
    const powerOnBtn = document.getElementById('powerOnBtn');
    const osDesktop = document.getElementById('osDesktop');

    if (!osWindow || !startMenu || !osDesktop) return;

    const ABOUT_ME_TEXT =
`Rupayan Chattaraj
-----------------
CSE student at Vellore Institute of Technology, Vellore.
Expected graduation: 2028.

Full stack developer - builds web apps, AI/ML tools and
computer-vision projects end to end.

Focus areas:
 - Frontend: HTML, CSS, JavaScript, React
 - Backend: Node.js, Flask, Python
 - Computer Vision: OpenCV, MediaPipe
 - Databases: MySQL, Oracle 21C

Team Leader, CipherSquad - Code2create 7.0 hackathon
(ACM-VIT), building MailMate.

Reach out via the Contact section below, or the socials
in the navigation bar.`;
        const PHOTOS = [
            'me.jpeg',
            'me1.jpeg'
    ];
    let photoIndex = 0;
    function renderPhotoApp() {
        winBody.innerHTML = '';
    const app = document.createElement('div');
    app.className = 'os-photo-app';

    if (!PHOTOS.length) {
        app.innerHTML = `<div class="os-photo-stage"><span class="os-photo-empty">No photos yet.<br>Add file paths to the PHOTOS array.</span></div>`;
        winBody.appendChild(app);
        return;
    }

    photoIndex = Math.max(0, Math.min(photoIndex, PHOTOS.length - 1));

    const stage = document.createElement('div');
    stage.className = 'os-photo-stage';

    const img = document.createElement('img');
    img.src = PHOTOS[photoIndex];
    img.alt = `Photo ${photoIndex + 1}`;
    stage.appendChild(img);

    if (PHOTOS.length > 1) {
        const prevBtn = document.createElement('button');
        prevBtn.className = 'os-photo-nav prev';
        prevBtn.textContent = '‹';
        prevBtn.addEventListener('click', () => { photoIndex = (photoIndex - 1 + PHOTOS.length) % PHOTOS.length; renderPhotoApp(); });

        const nextBtn = document.createElement('button');
        nextBtn.className = 'os-photo-nav next';
        nextBtn.textContent = '›';
        nextBtn.addEventListener('click', () => { photoIndex = (photoIndex + 1) % PHOTOS.length; renderPhotoApp(); });

        stage.appendChild(prevBtn);
        stage.appendChild(nextBtn);
    }

    app.appendChild(stage);

    if (PHOTOS.length > 1) {
        const footer = document.createElement('div');
        footer.className = 'os-photo-footer';
        PHOTOS.forEach((_, i) => {
            const dot = document.createElement('span');
            dot.className = 'os-photo-dot' + (i === photoIndex ? ' active' : '');
            dot.addEventListener('click', () => { photoIndex = i; renderPhotoApp(); });
            footer.appendChild(dot);
        });
        app.appendChild(footer);
    }

    winBody.appendChild(app);
}
    let runningApp = null;

    function closeStartMenu() { startMenu.classList.remove('open'); }
    function toggleStartMenu() { startMenu.classList.toggle('open'); }

    function setRunningIndicator(app) {
        tbRunning.innerHTML = '';
        if (!app) return;
        const icon = document.createElement('div');
        icon.className = 'tb-run-icon active';
        if (app.iconSrc) {
            const img = document.createElement('img');
            img.src = app.iconSrc;
            icon.appendChild(img);
        } else {
            icon.textContent = '📄';
            icon.style.fontSize = '0.55rem';
        }
        icon.addEventListener('click', restoreWindow);
        tbRunning.appendChild(icon);
    }

    function restoreWindow() {
        if (!runningApp) return;
        osWindow.classList.add('open');
    }

    function openApp(app) {
        closeStartMenu();

        if (app.type === 'scroll') {
            const target = document.getElementById('portfolio-cube-section');
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }

        runningApp = app;
        winTitle.textContent = app.name;
        winIcon.innerHTML = app.iconSrc ? `<img src="${app.iconSrc}" alt="">` : '📄';
        winBody.innerHTML = '';

        if (app.type === 'site') {
            winAddr.classList.add('visible');
            winAddrText.textContent = app.url.replace(/^https?:\/\//, '');
            const frame = document.createElement('iframe');
            frame.className = 'os-live-frame';
            frame.src = app.url;
            frame.loading = 'lazy';
            frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
            winBody.appendChild(frame);
        } else if (app.type === 'file') {
            winAddr.classList.remove('visible');
            const panel = document.createElement('div');
            panel.className = 'os-file-panel';
            panel.innerHTML = `
                <div class="file-panel-icon"><img src="${app.iconSrc}" alt=""></div>
                <p class="file-panel-name">${app.name}</p>
                <p class="file-panel-note">This project is a downloadable desktop application.</p>
                <a class="file-panel-btn" href="${app.url}" target="_blank" rel="noopener noreferrer">Download</a>`;
            winBody.appendChild(panel);
        } else if (app.type === 'text') {
            winAddr.classList.remove('visible');
            const textApp = document.createElement('div');
            textApp.className = 'os-text-app';
            const safe = ABOUT_ME_TEXT.replace(/&/g, '&amp;').replace(/</g, '&lt;');
            textApp.innerHTML = `<div class="os-text-toolbar">${app.name} - Notepad</div><div class="os-text-content">${safe}</div>`;
            winBody.appendChild(textApp);
        }
         else if (app.type === 'photos') {
            winAddr.classList.remove('visible');
            renderPhotoApp();
        }
        osWindow.classList.add('open');
        setRunningIndicator(app);
    }

    function closeWindow() {
        osWindow.classList.remove('open');
        winBody.innerHTML = '';
        runningApp = null;
        setRunningIndicator(null);
    }

    function minimizeWindow() {
        osWindow.classList.remove('open');
    }

    function readAppFromEl(el) {
        return {
            type: el.dataset.type,
            url: el.dataset.url,
            name: el.dataset.name || el.querySelector('span:last-child')?.textContent || '',
            iconSrc: el.querySelector('img') ? el.querySelector('img').getAttribute('src') : null
        };
    }

    osDesktop.querySelectorAll('.os-icon').forEach(el => {
        el.addEventListener('click', () => openApp(readAppFromEl(el)));
    });
    startMenu.querySelectorAll('.start-app').forEach(el => {
        el.addEventListener('click', () => openApp(readAppFromEl(el)));
    });

    startBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleStartMenu(); });
    osDesktop.addEventListener('click', closeStartMenu);
    document.addEventListener('click', (e) => {
        if (!startMenu.classList.contains('open')) return;
        if (startMenu.contains(e.target) || startBtn.contains(e.target)) return;
        closeStartMenu();
    });

    winCloseBtn.addEventListener('click', closeWindow);
    winMinBtn.addEventListener('click', minimizeWindow);

    shutdownBtn.addEventListener('click', () => {
        closeStartMenu();
        shutdownOverlay.classList.add('visible');
    });
    powerOnBtn.addEventListener('click', () => {
        shutdownOverlay.classList.remove('visible');
    });
})();
(function buildKeyboard() {
    const deck = document.querySelector('.keyboard-keys');
    if (!deck) return;
    const rows = [
        ['1','2','3','4','5','6','7','8','9','0','-','='],
        ['Q','W','E','R','T','Y','U','I','O','P','[',']'],
        ['A','S','D','F','G','H','J','K','L',';',"'",'Enter'],
        ['Z','X','C','V','B','N','M',',','.','/','Shift'],
        [{l:'Ctrl'},{l:'Alt'},{l:'',wide:true},{l:'Alt'},{l:'Ctrl'}]
    ];
    rows.forEach(rowSpec => {
        const row = document.createElement('div');
        row.className = 'kbd-row';
        rowSpec.forEach(item => {
            const label = typeof item === 'string' ? item : item.l;
            const wide = typeof item === 'object' && item.wide;
            const key = document.createElement('div');
            key.className = 'kbd-key' + (wide ? ' wide' : '');
            key.dataset.key = label === '' ? ' ' : label.toLowerCase();
            const span = document.createElement('span');
            span.textContent = label;
            key.appendChild(span);
            row.appendChild(key);
            key.addEventListener('pointerdown', () => key.classList.add('is-pressed'));
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(eventName => {
                key.addEventListener(eventName, () => key.classList.remove('is-pressed'));
            });
        });
        deck.appendChild(row);
    });

    const keyMap = new Map();
    deck.querySelectorAll('.kbd-key[data-key]').forEach(key => {
        const label = key.dataset.key;
        if (label) keyMap.set(label, key);
    });

    function isTypingTarget(target) {
        return target instanceof HTMLElement
            && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
    }

    window.addEventListener('keydown', event => {
        if (event.repeat || isTypingTarget(event.target)) return;
        const key = keyMap.get(event.key.toLowerCase());
        if (key) key.classList.add('is-pressed');
    });

    window.addEventListener('keyup', event => {
        const key = keyMap.get(event.key.toLowerCase());
        if (key) key.classList.remove('is-pressed');
    });
})();

(function certificateBooklet() {
    const booklet = document.querySelector('[data-certificate-booklet]');
    const stage = document.querySelector('[data-certificate-stage]');
    const lightbox = document.querySelector('[data-certificate-lightbox]');
    if (!booklet || !stage || !lightbox) return;

    const pages = Array.from(booklet.querySelectorAll('[data-certificate-page]'));
    const dots = Array.from(booklet.querySelectorAll('[data-certificate-dot]'));
    const counter = booklet.querySelector('.certificate-page-count');
    const prev = booklet.querySelector('[data-certificate-prev]');
    const next = booklet.querySelector('[data-certificate-next]');
    const close = lightbox.querySelector('[data-certificate-lightbox-close]');
    const lightboxImage = lightbox.querySelector('[data-certificate-lightbox-image]');
    let activeIndex = 0;

    function showPage(index, returnFocus) {
        const nextIndex = (index + pages.length) % pages.length;
        if (nextIndex === activeIndex && pages[activeIndex]?.classList.contains('is-active')) return;
        const previousIndex = activeIndex;
        activeIndex = nextIndex;
        booklet.dataset.pageDirection = activeIndex >= previousIndex ? 'forward' : 'backward';
        pages.forEach((page, pageIndex) => {
            const isActive = pageIndex === activeIndex;
            page.hidden = !isActive;
            page.classList.toggle('is-active', isActive);
        });
        dots.forEach((dot, dotIndex) => {
            const isActive = dotIndex === activeIndex;
            dot.classList.toggle('is-active', isActive);
            dot.setAttribute('aria-selected', String(isActive));
        });
        if (counter) counter.textContent = `${String(activeIndex + 1).padStart(2, '0')} / ${String(pages.length).padStart(2, '0')}`;
        if (returnFocus) dots[activeIndex].focus();
    }

    prev.addEventListener('click', () => showPage(activeIndex - 1));
    next.addEventListener('click', () => showPage(activeIndex + 1));
    dots.forEach((dot, index) => dot.addEventListener('click', () => showPage(index, true)));

    booklet.addEventListener('keydown', event => {
        if (event.key === 'ArrowLeft') { event.preventDefault(); showPage(activeIndex - 1, true); }
        if (event.key === 'ArrowRight') { event.preventDefault(); showPage(activeIndex + 1, true); }
    });

    function setBookState(isOpen) {
        booklet.classList.toggle('is-open', isOpen);
        booklet.classList.toggle('is-closed', !isOpen);
        booklet.dataset.scrollState = isOpen ? 'open' : 'closed';
        booklet.inert = !isOpen;
    }

    // Opening is presentation-only. Certificate browsing is intentionally
    // limited to the visible navigation controls, never the page scroll.
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !('IntersectionObserver' in window)) {
        setBookState(true);
    } else {
        const bookObserver = new IntersectionObserver(entries => {
            const entry = entries[0];
            setBookState(entry.isIntersecting && entry.intersectionRatio >= 0.22);
        }, { threshold: [0, 0.22, 0.45] });
        bookObserver.observe(stage);
    }

    booklet.querySelectorAll('[data-certificate-zoom]').forEach(button => {
        button.addEventListener('click', () => {
            const image = button.closest('.certificate-page').querySelector('img');
            lightboxImage.src = image.currentSrc || image.src;
            lightboxImage.alt = image.alt;
            lightbox.showModal();
            close.focus();
        });
    });

    close.addEventListener('click', () => lightbox.close());
    lightbox.addEventListener('click', event => {
        if (event.target === lightbox) lightbox.close();
    });
})();

/* ==========================================================================
   3D Underground Car Garage Background (Three.js + WebGL)
   ========================================================================== */
(function initGarage3DBackground() {
    const canvas = document.getElementById('garage-3d-canvas');
    if (!canvas || !window.THREE) return;

    const THREE = window.THREE;
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            powerPreference: 'high-performance',
            alpha: false
        });
    } catch (err) {
        return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('toneMapping' in renderer) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.18;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06080c);
    scene.fog = new THREE.FogExp2(0x06080c, 0.022);

    const camera = new THREE.PerspectiveCamera(
        44,
        window.innerWidth / Math.innerHeight,
        0.1,
        140
    );
    camera.position.set(0, 3.35, 14.5);

    // Master groups: worldGroup and its vertical mirror for the wet concrete showroom floor
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const reflectionGroup = new THREE.Group();
    reflectionGroup.scale.y = -1;
    reflectionGroup.position.y = -0.01;
    scene.add(reflectionGroup);

    // Lighting: moody industrial garage + NFS Heat neon light frames
    const ambientLight = new THREE.AmbientLight(0x88a2c4, 0.55);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xb8d8ff, 0x0a0d12, 0.65);
    hemiLight.position.set(0, 14, 0);
    scene.add(hemiLight);

    const keyLights = [
        { pos: [0, 8.5, 4], color: 0xeef6ff, intensity: 2.4, dist: 32 },
        { pos: [-7.5, 7.2, 2.5], color: 0xffd6a8, intensity: 1.7, dist: 26 },
        { pos: [7.5, 7.2, 2.5], color: 0xaad8ff, intensity: 1.85, dist: 26 },
        { pos: [-4.5, 6.8, -5.5], color: 0x99ccff, intensity: 1.5, dist: 24 },
        { pos: [4.5, 6.8, -5.5], color: 0xffb48a, intensity: 1.5, dist: 24 }
    ];
    keyLights.forEach(cfg => {
        const light = new THREE.PointLight(cfg.color, cfg.intensity, cfg.dist, 1.6);
        light.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
        scene.add(light);
    });

    // Procedural concrete + bay lines + wet puddle floor texture
    function createGarageFloorTexture() {
        const c = document.createElement('canvas');
        c.width = 1024;
        c.height = 1024;
        const ctx = c.getContext('2d');

        ctx.fillStyle = '#0d1016';
        ctx.fillRect(0, 0, 1024, 1024);

        // Concrete slab grid seams
        ctx.strokeStyle = 'rgba(255,255,255,0.045)';
        ctx.lineWidth = 2;
        for (let i = 0; i <= 1024; i += 128) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, 1024);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(1024, i);
            ctx.stroke();
        }

        // Subtle concrete speckle & wet patches
        for (let i = 0; i < 2400; i++) {
            const x = Math.random() * 1024;
            const y = Math.random() * 1024;
            const r = Math.random() * 2.4 + 0.5;
            const a = Math.random() * 0.04;
            ctx.fillStyle = `rgba(200,220,255,${a})`;
            ctx.fillRect(x, y, r, r);
        }

        // Yellow / white garage parking bay markings
        ctx.strokeStyle = 'rgba(245, 190, 65, 0.22)';
        ctx.lineWidth = 4;
        for (let x = 160; x <= 864; x += 220) {
            ctx.strokeRect(x, 180, 180, 300);
            ctx.strokeRect(x, 560, 180, 300);
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3, 3);
        return tex;
    }

    const floorGeo = new THREE.PlaneGeometry(54, 42);
    const floorMat = new THREE.MeshStandardMaterial({
        map: createGarageFloorTexture(),
        color: 0x12161f,
        metalness: 0.65,
        roughness: 0.22,
        transparent: true,
        opacity: 0.84
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    scene.add(floorMesh);

    // Helper to add static architecture to both world and reflection
    function addMirrored(mesh) {
        worldGroup.add(mesh);
        const clone = mesh.clone(true);
        reflectionGroup.add(clone);
    }

    // Garage Structure: Back corrugated wall, side walls, steel pillars, ceiling trusses, mezzanine catwalk
    const darkSteelMat = new THREE.MeshStandardMaterial({
        color: 0x161b24,
        metalness: 0.78,
        roughness: 0.36
    });
    const wallMat = new THREE.MeshStandardMaterial({
        color: 0x0d121a,
        metalness: 0.45,
        roughness: 0.62
    });
    const accentWallMat = new THREE.MeshStandardMaterial({
        color: 0x162436,
        metalness: 0.5,
        roughness: 0.48
    });
    const neonWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf2f8ff });
    const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x6ce8ff });
    const neonWarmMat = new THREE.MeshBasicMaterial({ color: 0xffaa55 });

    // Back wall & blue industrial bay doors (like Reference Image 1)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(44, 14, 0.5), wallMat);
    backWall.position.set(0, 7, -14.5);
    worldGroup.add(backWall);

    for (let i = -1; i <= 1; i++) {
        const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.2, 0.25), accentWallMat);
        bayDoor.position.set(i * 7.4, 2.7, -14.15);
        worldGroup.add(bayDoor);
    }

    // Mezzanine 2nd-floor catwalk & railing (Reference Image 1 & 4)
    const mezzanineFloor = new THREE.Mesh(new THREE.BoxGeometry(42, 0.38, 4.4), darkSteelMat);
    mezzanineFloor.position.set(0, 5.6, -12.3);
    worldGroup.add(mezzanineFloor);

    const railingTop = new THREE.Mesh(new THREE.BoxGeometry(42, 0.08, 0.08), darkSteelMat);
    railingTop.position.set(0, 6.75, -10.15);
    worldGroup.add(railingTop);

    const railingMid = new THREE.Mesh(new THREE.BoxGeometry(42, 0.05, 0.05), darkSteelMat);
    railingMid.position.set(0, 6.2, -10.15);
    worldGroup.add(railingMid);

    // Industrial yellow safety stairs on the right (Reference Image 4)
    const yellowRailMat = new THREE.MeshStandardMaterial({ color: 0xd9a826, metalness: 0.6, roughness: 0.35 });
    const stairGroup = new THREE.Group();
    for (let s = 0; s < 12; s++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.45), darkSteelMat);
        step.position.set(13.2, 0.45 + s * 0.44, -4.2 - s * 0.48);
        stairGroup.add(step);
    }
    const stairRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 7.8), yellowRailMat);
    stairRail.position.set(12.35, 3.7, -6.8);
    stairRail.rotation.x = 0.72;
    stairGroup.add(stairRail);
    worldGroup.add(stairGroup);

    // Steel I-beam columns & overhead roof trusses
    for (let z = -12; z <= 8; z += 5) {
        [-14.5, 14.5].forEach(x => {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 13, 0.55), darkSteelMat);
            col.position.set(x, 6.5, z);
            worldGroup.add(col);
        });
        const beam = new THREE.Mesh(new THREE.BoxGeometry(30, 0.42, 0.42), darkSteelMat);
        beam.position.set(0, 10.6, z);
        worldGroup.add(beam);

        // Overhead glowing shop light tubes
        const tube = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.09, 0.18), neonWhiteMat);
        tube.position.set(-5.8, 10.32, z);
        addMirrored(tube);

        const tube2 = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.09, 0.18), neonWhiteMat);
        tube2.position.set(5.8, 10.32, z);
        addMirrored(tube2);
    }

    // NFS Heat-style angled geometric LED light frames (Reference Image 3)
    function createNeonPortal(x, z, rotY, mat) {
        const portal = new THREE.Group();
        portal.position.set(x, 0, z);
        portal.rotation.y = rotY;

        const topBar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.09, 0.09), mat);
        topBar.position.set(0, 4.1, 0);
        portal.add(topBar);

        const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 4.3, 0.09), mat);
        leftLeg.position.set(-2.95, 2.05, 0);
        leftLeg.rotation.z = -0.14;
        portal.add(leftLeg);

        const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 4.3, 0.09), mat);
        rightLeg.position.set(2.95, 2.05, 0);
        rightLeg.rotation.z = 0.14;
        portal.add(rightLeg);

        // Floor LED strip bars
        const floorBarL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 4.6), mat);
        floorBarL.position.set(-2.7, 0.04, 0.2);
        portal.add(floorBarL);

        const floorBarR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 4.6), mat);
        floorBarR.position.set(2.7, 0.04, 0.2);
        portal.add(floorBarR);

        addMirrored(portal);
    }

    createNeonPortal(0, -1.6, 0.18, neonWhiteMat);
    createNeonPortal(-6.6, 1.2, 0.46, neonCyanMat);
    createNeonPortal(6.6, 1.0, -0.44, neonWarmMat);

    // Garage Props: Red mechanic rolling tool cabinets & stacked racing tire towers (Reference Image 4)
    const redToolMat = new THREE.MeshStandardMaterial({ color: 0xb81d24, metalness: 0.55, roughness: 0.32 });
    const tireRubberMat = new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0.15, roughness: 0.78 });

    [[-12.2, -7.5], [10.8, -8.2], [-11.8, 2.5]].forEach(([tx, tz]) => {
        const chest = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.65, 0.85), redToolMat);
        chest.position.set(tx, 0.825, tz);
        addMirrored(chest);
    });

    [[-11.2, -3.5, 5], [11.4, -1.2, 6], [-9.8, -10.5, 4], [9.4, -10.8, 5]].forEach(([rx, rz, count]) => {
        for (let i = 0; i < count; i++) {
            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.32, 20), tireRubberMat);
            tire.position.set(rx + (i % 2) * 0.04, 0.16 + i * 0.33, rz);
            worldGroup.add(tire);
        }
    });

    // Shared materials for 3D cars
    const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x09131f,
        metalness: 0.25,
        roughness: 0.08,
        reflectivity: 0.95,
        clearcoat: 1.0
    });
    const carbonMat = new THREE.MeshStandardMaterial({
        color: 0x15181e,
        metalness: 0.45,
        roughness: 0.35
    });
    const chromeMat = new THREE.MeshStandardMaterial({
        color: 0xdce4ee,
        metalness: 0.92,
        roughness: 0.14
    });
    const goldRimMat = new THREE.MeshStandardMaterial({
        color: 0xc59b48,
        metalness: 0.88,
        roughness: 0.2
    });
    const darkRimMat = new THREE.MeshStandardMaterial({
        color: 0x232730,
        metalness: 0.84,
        roughness: 0.24
    });
    const headlightMat = new THREE.MeshBasicMaterial({ color: 0xf5fbff });
    const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff2226 });
    const plateMat = new THREE.MeshBasicMaterial({ color: 0xe6c832 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xe02828, metalness: 0.5, roughness: 0.3 });

    // Sculpted 3D Sports / Tuner Car Builder
    function createCar3D(opts) {
        const car = new THREE.Group();

        const paintMat = new THREE.MeshPhysicalMaterial({
            color: opts.bodyColor,
            metalness: opts.metalness ?? 0.62,
            roughness: opts.roughness ?? 0.18,
            clearcoat: 1.0,
            clearcoatRoughness: 0.08
        });

        const hoodMat = opts.carbonHood ? carbonMat : paintMat;
        const roofMat = opts.blackRoof ? carbonMat : paintMat;
        const stripeMat = opts.stripeColor
            ? new THREE.MeshPhysicalMaterial({
                color: opts.stripeColor,
                metalness: 0.55,
                roughness: 0.2,
                clearcoat: 0.9
            })
            : null;

        // Lower chassis & side skirts
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.44, 4.55), paintMat);
        chassis.position.set(0, 0.46, 0);
        car.add(chassis);

        // Front splitter & carbon lip
        const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.09, 0.62), carbonMat);
        splitter.position.set(0, 0.24, 2.08);
        car.add(splitter);

        // Rear diffuser
        const diffuser = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.14, 0.45), carbonMat);
        diffuser.position.set(0, 0.27, -2.12);
        car.add(diffuser);

        // Sculpted sloped hood
        const hood = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.16, 1.52), hoodMat);
        hood.position.set(0, 0.72, 1.38);
        hood.rotation.x = 0.09;
        car.add(hood);

        // Widebody flared wheel arches (4 fenders)
        const archGeo = new THREE.BoxGeometry(0.18, 0.38, 0.96);
        [
            [-0.99, 0.52, 1.38],
            [0.99, 0.52, 1.38],
            [-0.99, 0.54, -1.36],
            [0.99, 0.54, -1.36]
        ].forEach(([ax, ay, az]) => {
            const arch = new THREE.Mesh(archGeo, paintMat);
            arch.position.set(ax, ay, az);
            car.add(arch);
        });

        // Aerodynamic greenhouse cabin (roof + sloped windshield + rear fastback glass)
        const cabinTop = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.42, 1.65), roofMat);
        cabinTop.position.set(0, 1.02, -0.18);
        car.add(cabinTop);

        const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 0.92), glassMat);
        windshield.position.set(0, 0.96, 0.58);
        windshield.rotation.x = -0.58;
        car.add(windshield);

        const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.46, 1.05), glassMat);
        rearGlass.position.set(0, 0.95, -0.98);
        rearGlass.rotation.x = 0.54;
        car.add(rearGlass);

        const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.34, 1.52), glassMat);
        sideWindows.position.set(0, 1.0, -0.18);
        car.add(sideWindows);

        // Rear trunk deck
        const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.98), paintMat);
        trunk.position.set(0, 0.74, -1.72);
        car.add(trunk);

        // Racing stripes (e.g. BMW M3 GTR Most Wanted blue stripes)
        if (stripeMat) {
            const hoodStripeL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 1.48), stripeMat);
            hoodStripeL.position.set(-0.34, 0.81, 1.38);
            hoodStripeL.rotation.x = 0.09;
            car.add(hoodStripeL);

            const hoodStripeR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 1.48), stripeMat);
            hoodStripeR.position.set(0.34, 0.81, 1.38);
            hoodStripeR.rotation.x = 0.09;
            car.add(hoodStripeR);

            const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.02, 1.6), stripeMat);
            roofStripe.position.set(0, 1.24, -0.18);
            car.add(roofStripe);

            const sideStripeL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 3.1), stripeMat);
            sideStripeL.position.set(-1.03, 0.52, 0);
            car.add(sideStripeL);

            const sideStripeR = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 3.1), stripeMat);
            sideStripeR.position.set(1.03, 0.52, 0);
            car.add(sideStripeR);
        }

        // Front intercooler & grille mesh
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, 0.08), chromeMat);
        grille.position.set(0, 0.38, 2.27);
        car.add(grille);

        // Side mirrors
        [-0.96, 0.96].forEach(mx => {
            const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.14), paintMat);
            mirror.position.set(mx, 0.88, 0.52);
            car.add(mirror);
        });

        // Rear GT Wing / Spoiler
        if (opts.wingType !== 'none') {
            const wingHeight = opts.wingType === 'gt' ? 1.16 : 0.98;
            const wingMat = opts.wingType === 'gt' ? carbonMat : paintMat;
            [-0.58, 0.58].forEach(sx => {
                const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.22), carbonMat);
                strut.position.set(sx, wingHeight - 0.14, -2.02);
                car.add(strut);
            });
            const blade = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.06, 0.34), wingMat);
            blade.position.set(0, wingHeight, -2.06);
            blade.rotation.x = 0.12;
            car.add(blade);

            // Wing endplates
            [-1.01, 1.01].forEach(ex => {
                const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.42), wingMat);
                endplate.position.set(ex, wingHeight, -2.06);
                car.add(endplate);
            });
        }

        // Glowing Headlights & Taillights + JDM License Plate
        [-0.68, 0.68].forEach(lx => {
            const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.08), headlightMat);
            hl.position.set(lx, 0.62, 2.26);
            car.add(hl);

            const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.08), taillightMat);
            tl.position.set(lx, 0.66, -2.26);
            car.add(tl);
        });

        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.04), plateMat);
        plate.position.set(0.48, 0.44, -2.28);
        car.add(plate);

        // Dual exhaust tips
        [-0.56, 0.56].forEach(ex => {
            const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 14), chromeMat);
            pipe.rotation.x = Math.PI / 2;
            pipe.position.set(ex, 0.26, -2.32);
            car.add(pipe);
        });

        // 4 Detailed 3D Wheels (Tire + Deep-Dish Rim + Spokes + Brake Caliper)
        const rimMat = opts.rimMat || chromeMat;
        const wheelPositions = [
            [-0.98, 0.36, 1.38],
            [0.98, 0.36, 1.38],
            [-0.98, 0.36, -1.36],
            [0.98, 0.36, -1.36]
        ];
        wheelPositions.forEach(([wx, wy, wz]) => {
            const wheelGroup = new THREE.Group();
            wheelGroup.position.set(wx, wy, wz);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 24), tireRubberMat);
            tire.rotation.z = Math.PI / 2;
            wheelGroup.add(tire);

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.29, 18), rimMat);
            rim.rotation.z = Math.PI / 2;
            wheelGroup.add(rim);

            for (let s = 0; s < 5; s++) {
                const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 0.44), rimMat);
                spoke.rotation.x = (s * Math.PI) / 5;
                wheelGroup.add(spoke);
            }

            const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.1), caliperMat);
            caliper.position.set(wx > 0 ? 0.04 : -0.04, 0.08, 0.1);
            wheelGroup.add(caliper);

            car.add(wheelGroup);
        });

        // Subtle underglow strip
        if (opts.underglow) {
            const glowMat = new THREE.MeshBasicMaterial({
                color: opts.underglow,
                transparent: true,
                opacity: 0.45
            });
            const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 4.1), glowMat);
            glowPlane.rotation.x = -Math.PI / 2;
            glowPlane.position.y = 0.03;
            car.add(glowPlane);
        }

        car.position.set(opts.x, 0, opts.z);
        car.rotation.y = opts.rotY;
        return car;
    }

    // Populate the 3D Garage with 6 Iconic JDM & Supercar Legends in a 3D Lineup
    const garageCars = [
        // 1. Center Hero: BMW M3 GTR Most Wanted (Silver + Bavarian Blue Stripes)
        {
            x: 0.2,
            z: 0.8,
            rotY: 0.38,
            bodyColor: 0xd8e0ea,
            stripeColor: 0x0f52ba,
            wingType: 'gt',
            rimMat: chromeMat,
            underglow: 0x38a8ff
        },
        // 2. Front-Left Bay: Honda NSX Type-R (Indy Yellow w/ Black Canopy)
        {
            x: -5.4,
            z: 3.1,
            rotY: 0.62,
            bodyColor: 0xe5b812,
            blackRoof: true,
            wingType: 'loop',
            rimMat: chromeMat,
            underglow: 0xffb830
        },
        // 3. Front-Right Bay: Silvia S15 Spec-R Drift (Sunset Orange + Carbon Hood & GT Wing)
        {
            x: 5.5,
            z: 3.2,
            rotY: -0.64,
            bodyColor: 0xf06418,
            carbonHood: true,
            blackRoof: true,
            wingType: 'gt',
            rimMat: darkRimMat,
            underglow: 0xff5520
        },
        // 4. Mid-Right Bay: Formula Red NSX / Lancer Evo IX
        {
            x: 6.4,
            z: -3.2,
            rotY: -0.42,
            bodyColor: 0xc8141e,
            blackRoof: true,
            wingType: 'gt',
            rimMat: goldRimMat,
            underglow: 0xff2a38
        },
        // 5. Mid-Left Bay: Bayside Blue Nissan Skyline GT-R R34
        {
            x: -6.4,
            z: -3.0,
            rotY: 0.45,
            bodyColor: 0x1558c8,
            wingType: 'loop',
            rimMat: goldRimMat,
            underglow: 0x2890ff
        },
        // 6. Rear-Center Under Mezzanine: Pearl White Kouki S14 / Skyline Coupe
        {
            x: -0.4,
            z: -6.8,
            rotY: 1.18,
            bodyColor: 0xf0f4fa,
            blackRoof: true,
            wingType: 'loop',
            rimMat: darkRimMat,
            underglow: 0x88d4ff
        }
    ];

    const carMeshes = garageCars.map(cfg => {
        const car = createCar3D(cfg);
        addMirrored(car);
        return car;
    });

    // Floating atmospheric garage dust particles in the spotlight beams
    const dustCount = 220;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
        dustPositions[i * 3] = (Math.random() - 0.5) * 28;
        dustPositions[i * 3 + 1] = Math.random() * 9 + 0.4;
        dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 22;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
        color: 0xbbe2ff,
        size: 0.065,
        transparent: true,
        opacity: 0.42
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Interactive 3D camera state (mouse look + scroll depth + slow cinematic showroom orbit)
    let pointerX = 0;
    let pointerY = 0;
    let smoothX = 0;
    let smoothY = 0;
    let scrollRatio = 0;

    window.addEventListener('pointermove', e => {
        pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
        pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });

    window.addEventListener('scroll', () => {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        scrollRatio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    }, { passive: true });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    const clock = new THREE.Clock();
    function animateGarage() {
        requestAnimationFrame(animateGarage);
        const t = clock.getElapsedTime();

        smoothX += (pointerX - smoothX) * 0.045;
        smoothY += (pointerY - smoothY) * 0.045;

        // Cinematic 3D camera sweep across the cars + mouse & scroll parallax
        const orbitAngle = Math.sin(t * 0.22) * 0.36 + smoothX * 0.34;
        const radius = 13.8 - scrollRatio * 2.6;
        camera.position.x = Math.sin(orbitAngle) * radius * 0.52;
        camera.position.z = Math.cos(orbitAngle) * radius - scrollRatio * 1.8;
        camera.position.y = 3.15 + Math.sin(t * 0.35) * 0.22 - smoothY * 0.45 + scrollRatio * 0.65;

        camera.lookAt(
            smoothX * 1.4,
            1.05 - smoothY * 0.35,
            -1.4 - scrollRatio * 2.2
        );

        dustPoints.rotation.y = t * 0.018;
        renderer.render(scene, camera);
    }

    animateGarage();
})();
