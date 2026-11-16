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
   Luxury 3D Automotive Garage Experience, 360° Car Inspector & Executive Desk
   Uses the cars in the local cars/ folder
   ========================================================================== */
(function initPortfolioGarageExperience() {
    // 1. Master Catalog of the 5 Cars from /cars folder
    const CARS_DATA = [
        {
            id: 'm3gtr',
            bay: 'BAY 01 · BMW M3 GTR MOST WANTED',
            brandKicker: 'BMW MOTORSPORT · 2005 GT2 LEGEND',
            brand: 'BMW Motorsport',
            model: 'BMW M3 GTR (E46) Most Wanted',
            shortModel: 'M3 GTR Most Wanted',
            image: 'cars/download.jpeg',
            photoLabel: 'ARCHIVE PHOTO · BMW M3 GTR (E46)',
            summary: '4.0L Naturally Aspirated Flat-Plane V8 built for the American Le Mans Series with straight-cut sequential transmission and iconic silver-and-blue livery.',
            topSpeed: 312,
            topSpeedMph: 194,
            topSpeedPct: 89,
            accel: '3.3s',
            accelSub: 'Launch Control',
            accelPct: 90,
            hp: 493,
            hpRpm: '7,500 RPM',
            hpPct: 78,
            torque: '500 Nm (369 lb-ft)',
            torquePct: 76,
            braking: '96 / 100 · 6-Piston Brembo',
            brakingPct: 96,
            handling: '98 / 100 · 1.38G Lateral',
            handlingPct: 98,
            engine: '4.0L P60B40 Flat-Plane V8',
            trans: '6-Speed Straight-Cut RWD',
            weight: '1,120 kg (Carbon Widebody)',
            chassisClass: 'GT2 Le Mans Homologation',
            idleRpm: 950,
            redlineRpm: 8200,
            baseFreq: 92,
            accentHex: '#38a8ff',
            accentRgb: '56, 168, 255',
            bodyColor: 0xdce4ee,
            stripeColor: 0x0d56c8,
            rimColor: 0xe2eaf4,
            interiorColor: 0x1a2840,
            engineColor: 0x2a68c8,
            doorStyle: 'coupe',
            wingType: 'gt',
            underglow: 'rgba(56, 168, 255, 0.36)',
            beamColor: 'rgba(205, 238, 255, 0.22)',
            x: 0.0,
            z: 1.5,
            yaw: 0.42
        },
        {
            id: 'rx7',
            bay: 'BAY 02 · MAZDA RX-7 FD3S SPIRIT R',
            brandKicker: 'MAZDASPEED · 2002 JDM ROTARY ICON',
            brand: 'Mazda / Mazdaspeed',
            model: 'Mazda RX-7 FD3S Spirit R Touge',
            shortModel: 'RX-7 FD3S Spirit R',
            image: 'cars/images.jpeg',
            photoLabel: 'ARCHIVE PHOTO · MAZDA RX-7 FD3S',
            summary: 'Featherweight 50:50 balanced twin-rotor sequential twin-turbo chassis dressed in full Touge drift aero, carbon hood, and high-mount GT wing.',
            topSpeed: 298,
            topSpeedMph: 185,
            topSpeedPct: 84,
            accel: '3.6s',
            accelSub: 'Sequential Boost',
            accelPct: 86,
            hp: 420,
            hpRpm: '8,500 RPM',
            hpPct: 72,
            torque: '480 Nm (354 lb-ft)',
            torquePct: 72,
            braking: '92 / 100 · 4-Piston Endless',
            brakingPct: 92,
            handling: '97 / 100 · 50:50 Balance',
            handlingPct: 97,
            engine: '1.3L 13B-REW Twin-Rotor Turbo',
            trans: '5-Speed Close-Ratio RWD',
            weight: '1,210 kg (Lightweight Spec)',
            chassisClass: 'JDM Touge Time-Attack',
            idleRpm: 1100,
            redlineRpm: 9000,
            baseFreq: 124,
            accentHex: '#ff3b6b',
            accentRgb: '255, 59, 107',
            bodyColor: 0xe61c4c,
            stripeColor: 0xf4f7fb,
            carbonHood: true,
            blackRoof: true,
            rimColor: 0x262b34,
            interiorColor: 0x2e121c,
            engineColor: 0xe62e5c,
            doorStyle: 'coupe',
            wingType: 'gt',
            underglow: 'rgba(255, 59, 107, 0.35)',
            beamColor: 'rgba(255, 225, 235, 0.20)',
            x: -5.4,
            z: 2.8,
            yaw: 0.64
        },
        {
            id: 'p1',
            bay: 'BAY 03 · McLAREN P1 VOLCANO ORANGE',
            brandKicker: 'McLAREN AUTOMOTIVE · 2015 HYPERCAR',
            brand: 'McLaren Automotive',
            model: 'McLaren P1 (Volcano Orange)',
            shortModel: 'McLaren P1',
            image: 'cars/images (1).jpeg',
            photoLabel: 'ARCHIVE PHOTO · McLAREN P1',
            summary: 'Carbon MonoCage hybrid hypercar pairing a 3.8L twin-turbo V8 with an IPAS electric motor and RaceActive Chassis Control for 600 kg of downforce.',
            topSpeed: 350,
            topSpeedMph: 217,
            topSpeedPct: 100,
            accel: '2.8s',
            accelSub: 'IPAS E-Boost',
            accelPct: 97,
            hp: 903,
            hpRpm: '7,500 RPM',
            hpPct: 100,
            torque: '900 Nm (664 lb-ft)',
            torquePct: 100,
            braking: '99 / 100 · Akebono Carbon + DRS',
            brakingPct: 99,
            handling: '99 / 100 · RaceActive RCC',
            handlingPct: 99,
            engine: '3.8L Twin-Turbo V8 + E-Motor',
            trans: '7-Speed Graziano SSG RWD',
            weight: '1,395 kg (Carbon MonoCage)',
            chassisClass: 'Ultimate Hybrid Hypercar',
            idleRpm: 900,
            redlineRpm: 8500,
            baseFreq: 105,
            accentHex: '#ff781f',
            accentRgb: '255, 120, 31',
            bodyColor: 0xe85612,
            blackRoof: true,
            rimColor: 0x242830,
            interiorColor: 0x2c1a10,
            engineColor: 0xff6a18,
            doorStyle: 'butterfly',
            wingType: 'loop',
            underglow: 'rgba(255, 120, 31, 0.36)',
            beamColor: 'rgba(255, 240, 215, 0.22)',
            x: 5.4,
            z: 2.7,
            yaw: -0.66
        },
        {
            id: 'diablo',
            bay: 'BAY 04 · LAMBORGHINI DIABLO SV V12',
            brandKicker: 'AUTOMOBILI LAMBORGHINI · 1999 V12 ICON',
            brand: 'Automobili Lamborghini',
            model: 'Lamborghini Diablo SV (Giallo Orion)',
            shortModel: 'Diablo SV V12',
            image: 'cars/images (2).jpeg',
            photoLabel: 'ARCHIVE PHOTO · LAMBORGHINI DIABLO SV',
            summary: 'Pure Sant’Agata naturally aspirated 5.7-liter V12 supercar finished in Giallo Orion with signature SV side graphics, scissor doors, and gated manual.',
            topSpeed: 328,
            topSpeedMph: 204,
            topSpeedPct: 94,
            accel: '3.8s',
            accelSub: 'Gated 5-Speed',
            accelPct: 84,
            hp: 510,
            hpRpm: '7,100 RPM',
            hpPct: 80,
            torque: '580 Nm (428 lb-ft)',
            torquePct: 82,
            braking: '90 / 100 · Ventilated Brembo',
            brakingPct: 90,
            handling: '93 / 100 · Wide-Track SV',
            handlingPct: 93,
            engine: '5.7L Naturally Aspirated V12',
            trans: '5-Speed Dogleg Gated Manual',
            weight: '1,530 kg (Tubular Spaceframe)',
            chassisClass: '90s V12 Poster Supercar',
            idleRpm: 900,
            redlineRpm: 7800,
            baseFreq: 86,
            accentHex: '#f5c418',
            accentRgb: '245, 196, 24',
            bodyColor: 0xf2c216,
            stripeColor: 0x181c24,
            rimColor: 0xdce4ee,
            interiorColor: 0x262212,
            engineColor: 0xd4a618,
            doorStyle: 'scissor',
            wingType: 'loop',
            underglow: 'rgba(245, 196, 24, 0.34)',
            beamColor: 'rgba(255, 246, 200, 0.20)',
            x: -6.4,
            z: -2.8,
            yaw: 0.48
        },
        {
            id: 'senna',
            bay: 'BAY 05 · McLAREN SENNA GTR LM #24',
            brandKicker: 'McLAREN MSO · 2020 LE MANS TRIBUTE',
            brand: 'McLaren Special Operations',
            model: 'McLaren Senna GTR LM #24',
            shortModel: 'Senna GTR LM #24',
            image: 'cars/images (3).jpeg',
            photoLabel: 'ARCHIVE PHOTO · McLAREN SENNA GTR LM',
            summary: 'Track-only MSO masterpiece honoring the 1995 Le Mans-winning F1 GTR, generating over 1,000 kg of aerodynamic downforce with an 833 HP twin-turbo V8.',
            topSpeed: 340,
            topSpeedMph: 211,
            topSpeedPct: 97,
            accel: '2.7s',
            accelSub: 'Slick Tire Launch',
            accelPct: 99,
            hp: 833,
            hpRpm: '7,250 RPM',
            hpPct: 95,
            torque: '800 Nm (590 lb-ft)',
            torquePct: 94,
            braking: '100 / 100 · LMP1 Carbon + Airbrake',
            brakingPct: 100,
            handling: '100 / 100 · 1,000+ kg Downforce',
            handlingPct: 100,
            engine: '4.0L M840TR Twin-Turbo V8',
            trans: '7-Speed Race SSG RWD',
            weight: '1,188 kg (Dry Track Spec)',
            chassisClass: 'Ultimate Track GT Hypercar',
            idleRpm: 1050,
            redlineRpm: 8800,
            baseFreq: 112,
            accentHex: '#ff2e44',
            accentRgb: '255, 46, 68',
            bodyColor: 0xd9182e,
            stripeColor: 0x1e2430,
            carbonHood: true,
            blackRoof: true,
            rimColor: 0x20242c,
            interiorColor: 0x2a1016,
            engineColor: 0xff2e44,
            doorStyle: 'butterfly',
            wingType: 'gt',
            underglow: 'rgba(255, 46, 68, 0.36)',
            beamColor: 'rgba(255, 230, 230, 0.22)',
            x: 6.4,
            z: -2.7,
            yaw: -0.46
        }
    ];

    // Preload the 5 real car images from /cars
    const loadedCarImages = CARS_DATA.map(car => {
        if (typeof Image === 'undefined') return null;
        const img = new Image();
        img.src = car.image;
        return img;
    });

    function shadeHex(hex, factor, alpha) {
        const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * factor)));
        const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * factor)));
        const b = Math.min(255, Math.max(0, Math.round((hex & 255) * factor)));
        return alpha !== undefined ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
    }

    // Dynamic 3D Car Mesh Builder with Animated Doors, Hood, Trunk, Headlights, Active Wing & Wheels
    function buildDynamicCarFaces(car, state, isReflection) {
        const faces = [];
        const cosY = Math.cos(state.yaw);
        const sinY = Math.sin(state.yaw);
        const pitch = state.pitch || 0;
        const ySign = isReflection ? -1 : 1;

        function toWorld(lx, ly, lz) {
            const py = ly + lz * pitch + (state.vibY || 0);
            const wx = state.x + lx * cosY + lz * sinY;
            const wz = state.z - lx * sinY + lz * cosY;
            const wy = (py + 0.02) * ySign;
            return [wx, wy, wz];
        }

        function addQuad(p0, p1, p2, p3, hexColor, shade, strokeHex, specBoost) {
            const w0 = toWorld(p0[0], p0[1], p0[2]);
            const w1 = toWorld(p1[0], p1[1], p1[2]);
            const w2 = toWorld(p2[0], p2[1], p2[2]);
            const w3 = toWorld(p3[0], p3[1], p3[2]);

            const ux = w1[0] - w0[0], uy = w1[1] - w0[1], uz = w1[2] - w0[2];
            const vx = w3[0] - w0[0], vy = w3[1] - w0[1], vz = w3[2] - w0[2];
            let nx = uy * vz - uz * vy;
            let ny = uz * vx - ux * vz;
            let nz = ux * vy - uy * vx;
            const nl = Math.hypot(nx, ny, nz) || 1;
            nx /= nl; ny /= nl; nz /= nl;

            const lightDot = Math.max(0, nx * 0.30 + Math.abs(ny) * 0.78 + nz * 0.34);
            const finalShade = (shade || 1) * (0.58 + lightDot * 0.56 + (specBoost || 0));
            const alpha = isReflection ? 0.24 : 1;

            faces.push({
                pts3d: [w0, w1, w2, w3],
                fill: shadeHex(hexColor, finalShade, alpha),
                stroke: isReflection
                    ? null
                    : strokeHex
                        ? shadeHex(strokeHex, finalShade * 1.15, 0.58)
                        : shadeHex(hexColor, finalShade * 1.24, 0.38),
                lw: 0.9
            });
        }

        const body = car.bodyColor;
        const hoodCol = car.carbonHood ? 0x161920 : body;
        const roofCol = car.blackRoof ? 0x12161f : body;
        const glassCol = 0x0b1929;
        const carbonCol = 0x14171d;

        const doorOpen = state.doorAngle || 0;
        const hoodOpen = state.hoodAngle || 0;
        const trunkOpen = state.trunkAngle || 0;
        const aeroOpen = state.aeroAngle || 0;
        const lightsOn = state.lightsOn !== false;

        // Interior Cabin Tub & Racing Bucket Seats + Steering Wheel (Visible when doors open)
        addQuad([-0.78, 0.24, -0.85], [0.78, 0.24, -0.85], [0.78, 0.24, 0.65], [-0.78, 0.24, 0.65], 0x10141c, 0.85);
        [-0.42, 0.42].forEach(sx => {
            addQuad([sx - 0.22, 0.26, -0.52], [sx + 0.22, 0.26, -0.52], [sx + 0.20, 0.88, -0.68], [sx - 0.20, 0.88, -0.68], car.interiorColor || 0x222834, 1.15);
            addQuad([sx - 0.22, 0.26, -0.52], [sx + 0.22, 0.26, -0.52], [sx + 0.22, 0.32, -0.05], [sx - 0.22, 0.32, -0.05], car.interiorColor || 0x222834, 1.0);
        });
        addQuad([-0.78, 0.52, 0.42], [0.78, 0.52, 0.42], [0.80, 0.74, 0.62], [-0.80, 0.74, 0.62], 0x161b24, 1.05);
        addQuad([-0.54, 0.60, 0.28], [-0.30, 0.60, 0.28], [-0.30, 0.82, 0.34], [-0.54, 0.82, 0.34], 0x283242, 1.2, 0x9fe8dc);

        // Front Engine Bay & Strut Tower Brace (Visible when hood opens)
        if (hoodOpen > 0.02) {
            addQuad([-0.78, 0.38, 0.68], [0.78, 0.38, 0.68], [0.74, 0.38, 1.98], [-0.74, 0.38, 1.98], 0x11151d, 0.9);
            addQuad([-0.46, 0.42, 0.85], [0.46, 0.42, 0.85], [0.44, 0.64, 1.78], [-0.44, 0.64, 1.78], car.engineColor || 0x38a8ff, 1.25, 0xffffff);
            addQuad([-0.82, 0.65, 1.28], [0.82, 0.65, 1.28], [0.82, 0.67, 1.38], [-0.82, 0.67, 1.38], 0xdce4ee, 1.3);
        }

        // Rear Engine / Trunk Bay (Visible when trunk opens)
        if (trunkOpen > 0.02) {
            addQuad([-0.76, 0.44, -2.18], [0.76, 0.44, -2.18], [0.78, 0.44, -1.52], [-0.78, 0.44, -1.52], 0x12161e, 0.92);
            addQuad([-0.45, 0.48, -2.06], [0.45, 0.48, -2.06], [0.45, 0.68, -1.60], [-0.45, 0.68, -1.60], car.engineColor || 0xc89e46, 1.2, 0xffffff);
        }

        // Rear Quarter Panels & Front Widebody Fenders
        const rearStations = [
            [-2.28, 0.96, 0.20, 0.92, 0.68],
            [-1.72, 1.04, 0.18, 0.98, 0.76],
            [-0.82, 1.02, 0.17, 0.95, 0.78]
        ];
        for (let i = 0; i < rearStations.length - 1; i++) {
            const a = rearStations[i], b = rearStations[i + 1];
            addQuad([-a[1], a[2], a[0]], [-b[1], b[2], b[0]], [-b[3], b[4], b[0]], [-a[3], a[4], a[0]], body, 0.92);
            addQuad([ b[1], b[2], b[0]], [ a[1], a[2], a[0]], [ a[3], a[4], a[0]], [ b[3], b[4], b[0]], body, 0.96);
        }

        const frontStations = [
            [0.62, 1.01, 0.17, 0.94, 0.75],
            [1.32, 1.04, 0.18, 0.96, 0.72],
            [2.04, 0.96, 0.19, 0.88, 0.60],
            [2.30, 0.92, 0.18, 0.82, 0.44]
        ];
        for (let i = 0; i < frontStations.length - 1; i++) {
            const a = frontStations[i], b = frontStations[i + 1];
            addQuad([-a[1], a[2], a[0]], [-b[1], b[2], b[0]], [-b[3], b[4], b[0]], [-a[3], a[4], a[0]], body, 0.92);
            addQuad([ b[1], b[2], b[0]], [ a[1], a[2], a[0]], [ a[3], a[4], a[0]], [ b[3], b[4], b[0]], body, 0.96);
        }

        // Animated Left & Right Doors
        const dAng = doorOpen * 0.92;
        const dLift = car.doorStyle === 'scissor'
            ? doorOpen * 0.78
            : car.doorStyle === 'butterfly'
                ? doorOpen * 0.56
                : 0;
        const dOut = car.doorStyle === 'scissor' ? doorOpen * 0.32 : Math.sin(dAng) * 1.15;
        const dBackZ = 0.62 - Math.cos(dAng * (car.doorStyle === 'scissor' ? 0.35 : 0.85)) * 1.44;

        addQuad(
            [-1.01 - dOut, 0.17 + dLift, dBackZ],
            [-1.01, 0.17, 0.62],
            [-0.94, 0.75, 0.62],
            [-0.95 - dOut * 0.92, 0.78 + dLift, dBackZ],
            body, 0.98
        );
        addQuad(
            [1.01, 0.17, 0.62],
            [1.01 + dOut, 0.17 + dLift, dBackZ],
            [0.95 + dOut * 0.92, 0.78 + dLift, dBackZ],
            [0.94, 0.75, 0.62],
            body, 1.02
        );

        if (car.stripeColor && doorOpen < 0.1) {
            addQuad([-1.03, 0.36, -1.55], [-1.03, 0.36, 1.45], [-0.97, 0.62, 1.45], [-0.97, 0.62, -1.55], car.stripeColor, 1.08);
            addQuad([ 1.03, 0.36,  1.45], [ 1.03, 0.36, -1.55], [ 0.97, 0.62, -1.55], [ 0.97, 0.62,  1.45], car.stripeColor, 1.08);
        }

        // Front Carbon Aero Splitter & Intercooler
        addQuad([-0.98, 0.15, 2.38], [0.98, 0.15, 2.38], [0.94, 0.22, 2.12], [-0.94, 0.22, 2.12], carbonCol, 0.9);
        addQuad([-0.82, 0.44, 2.30], [0.82, 0.44, 2.30], [0.88, 0.60, 2.04], [-0.88, 0.60, 2.04], hoodCol, 1.05);
        addQuad([-0.56, 0.21, 2.31], [0.56, 0.21, 2.31], [0.56, 0.40, 2.31], [-0.56, 0.40, 2.31], 0x9fb0c4, 1.1);

        // Animated Front Hood
        const hLift = Math.sin(hoodOpen * 0.75) * 0.95;
        const hTipZ = 0.62 + Math.cos(hoodOpen * 0.75) * 1.42;
        addQuad([-0.88, 0.60 + hLift, hTipZ], [0.88, 0.60 + hLift, hTipZ], [0.94, 0.75, 0.62], [-0.94, 0.75, 0.62], hoodCol, 1.14, null, 0.12);
        if (car.stripeColor) {
            addQuad([-0.46, 0.61 + hLift, hTipZ], [-0.14, 0.61 + hLift, hTipZ], [-0.16, 0.76, 0.64], [-0.48, 0.76, 0.64], car.stripeColor, 1.18);
            addQuad([ 0.14, 0.61 + hLift, hTipZ], [ 0.46, 0.61 + hLift, hTipZ], [ 0.48, 0.76, 0.64], [ 0.16, 0.76, 0.64], car.stripeColor, 1.18);
        }

        // Windshield, Roof & Rear Glass
        addQuad([-0.84, 0.75, 0.62], [0.84, 0.75, 0.62], [0.74, 1.16, -0.05], [-0.74, 1.16, -0.05], glassCol, 1.35, 0x3a6288, 0.25);
        addQuad([-0.74, 1.16, -0.05], [0.74, 1.16, -0.05], [0.72, 1.13, -0.82], [-0.72, 1.13, -0.82], roofCol, 1.16, null, 0.14);
        if (car.stripeColor) {
            addQuad([-0.32, 1.17, -0.05], [0.32, 1.17, -0.05], [0.30, 1.14, -0.82], [-0.30, 1.14, -0.82], car.stripeColor, 1.2);
        }
        addQuad([-0.72, 1.13, -0.82], [0.72, 1.13, -0.82], [0.84, 0.78, -1.62], [-0.84, 0.78, -1.62], glassCol, 1.25, 0x335577, 0.18);
        if (doorOpen < 0.08) {
            addQuad([-0.92, 0.75, 0.56], [-0.74, 1.15, -0.06], [-0.72, 1.12, -0.80], [-0.93, 0.78, -1.48], glassCol, 1.2, 0x2d4b6a);
            addQuad([ 0.92, 0.75, 0.56], [ 0.93, 0.78, -1.48], [ 0.72, 1.12, -0.80], [ 0.74, 1.15, -0.06], glassCol, 1.25, 0x2d4b6a);
        }

        // Animated Rear Trunk / Engine Deck
        const tLift = Math.sin(trunkOpen * 0.72) * 0.62;
        const tTipZ = -1.62 - Math.cos(trunkOpen * 0.72) * 0.66;
        addQuad([-0.92, 0.78, -1.62], [0.92, 0.78, -1.62], [0.90, 0.68 + tLift, tTipZ], [-0.90, 0.68 + tLift, tTipZ], hoodCol, 1.04);
        addQuad([-0.92, 0.20, -2.28], [0.92, 0.20, -2.28], [0.90, 0.68, -2.28], [-0.90, 0.68, -2.28], carbonCol, 0.88);

        // Headlights & Taillights
        const hlCol = lightsOn ? 0xf6fcff : 0x2c3646;
        const hlBoost = lightsOn ? 0.45 : 0;
        addQuad([-0.84, 0.46, 2.24], [-0.46, 0.44, 2.29], [-0.46, 0.56, 2.25], [-0.84, 0.58, 2.20], hlCol, 1.6, 0x88e5ff, hlBoost);
        addQuad([ 0.46, 0.44, 2.29], [ 0.84, 0.46, 2.24], [ 0.84, 0.58, 2.20], [ 0.46, 0.56, 2.25], hlCol, 1.6, 0x88e5ff, hlBoost);

        const tlCol = lightsOn ? 0xff1e27 : 0x521218;
        addQuad([-0.86, 0.50, -2.29], [-0.34, 0.50, -2.29], [-0.34, 0.63, -2.29], [-0.86, 0.63, -2.29], tlCol, 1.55, 0xff6b6b, hlBoost);
        addQuad([ 0.34, 0.50, -2.29], [ 0.86, 0.50, -2.29], [ 0.86, 0.63, -2.29], [ 0.34, 0.63, -2.29], tlCol, 1.55, 0xff6b6b, hlBoost);
        addQuad([ 0.26, 0.28, -2.30], [ 0.64, 0.28, -2.30], [ 0.64, 0.44, -2.30], [ 0.26, 0.44, -2.30], 0xe8c828, 1.3);

        // Active Hydraulic Rear Wing / Spoiler
        const wBoost = aeroOpen * 0.16;
        if (car.wingType === 'gt') {
            addQuad([-0.55, 0.72, -1.95], [-0.55, 0.72, -2.18], [-0.55, 1.16 + wBoost, -2.22], [-0.55, 1.16 + wBoost, -2.02], carbonCol, 1.0);
            addQuad([ 0.55, 0.72, -1.95], [ 0.55, 0.72, -2.18], [ 0.55, 1.16 + wBoost, -2.22], [ 0.55, 1.16 + wBoost, -2.02], carbonCol, 1.0);
            addQuad([-1.04, 1.16 + wBoost, -1.96], [1.04, 1.16 + wBoost, -1.96], [1.04, 1.22 + wBoost, -2.28], [-1.04, 1.22 + wBoost, -2.28], carbonCol, 1.25, 0x3b4454);
            addQuad([-1.05, 1.06 + wBoost, -1.92], [-1.05, 1.06 + wBoost, -2.32], [-1.05, 1.28 + wBoost, -2.32], [-1.05, 1.28 + wBoost, -1.92], body, 1.1);
            addQuad([ 1.05, 1.06 + wBoost, -1.92], [ 1.05, 1.06 + wBoost, -2.32], [ 1.05, 1.28 + wBoost, -2.32], [ 1.05, 1.28 + wBoost, -1.92], body, 1.1);
        } else {
            addQuad([-0.92, 0.70, -2.05], [0.92, 0.70, -2.05], [0.92, 0.94 + wBoost, -2.26], [-0.92, 0.94 + wBoost, -2.26], body, 1.12);
        }

        // 4 Rotating 3D Wheels
        const wheelSpin = state.wheelSpin || 0;
        const wheelLocs = [
            [-1.02, 0.35,  1.34],
            [ 1.02, 0.35,  1.34],
            [-1.02, 0.36, -1.36],
            [ 1.02, 0.36, -1.36]
        ];
        const segs = 10;
        wheelLocs.forEach(([wx, wy, wz]) => {
            const rTire = wy;
            const rRim = wy * 0.72;
            const xOut = wx > 0 ? wx + 0.05 : wx - 0.05;
            const xIn  = wx > 0 ? wx - 0.22 : wx + 0.22;

            const outerTire = [];
            const outerRim = [];
            for (let k = 0; k < segs; k++) {
                const ang = (k / segs) * Math.PI * 2 + wheelSpin;
                const cy = wy + Math.sin(ang) * rTire;
                const cz = wz + Math.cos(ang) * rTire;
                const ry = wy + Math.sin(ang) * rRim;
                const rz = wz + Math.cos(ang) * rRim;

                const nextAng = ((k + 1) / segs) * Math.PI * 2 + wheelSpin;
                const ncy = wy + Math.sin(nextAng) * rTire;
                const ncz = wz + Math.cos(nextAng) * rTire;

                addQuad([xIn, cy, cz], [xOut, cy, cz], [xOut, ncy, ncz], [xIn, ncy, ncz], 0x12151c, 0.9);
                outerTire.push(toWorld(xOut, cy, cz));
                outerRim.push(toWorld(xOut + (wx > 0 ? 0.01 : -0.01), ry, rz));
            }
            faces.push({
                pts3d: outerTire,
                fill: shadeHex(0x141820, 0.95, isReflection ? 0.22 : 1),
                stroke: isReflection ? null : 'rgba(60,72,90,0.45)',
                lw: 0.8
            });
            faces.push({
                pts3d: outerRim,
                fill: shadeHex(car.rimColor, 1.18, isReflection ? 0.24 : 1),
                stroke: isReflection ? null : shadeHex(0xffffff, 1.0, 0.58),
                lw: 1.1
            });
        });

        return faces;
    }

    // =========================================================================
    // PART A: Scroll-Driven 3D Luxury Garage Background (#garage-3d-canvas)
    // =========================================================================
    (function initBackgroundGarage() {
        const canvas = document.getElementById('garage-3d-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let W = 0, H = 0, dpr = 1;
        function resize() {
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = Math.max(1, window.innerWidth);
            H = Math.max(1, window.innerHeight);
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);
            canvas.style.width = W + 'px';
            canvas.style.height = H + 'px';
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        resize();
        window.addEventListener('resize', resize);

        const cam = {
            x: 0, y: 3.1, z: 12.6,
            targetX: 0, targetY: 0.95, targetZ: -1.6,
            fov: 52,
            rightX: 1, rightY: 0, rightZ: 0,
            upX: 0, upY: 1, upZ: 0,
            fwdX: 0, fwdY: 0, fwdZ: -1,
            focal: 700
        };

        let pointerX = 0, pointerY = 0, smoothPX = 0, smoothPY = 0;
        let targetScroll = 0, smoothScroll = 0, prevSmoothScroll = 0;

        window.addEventListener('pointermove', e => {
            pointerX = (e.clientX / Math.max(1, W) - 0.5) * 2;
            pointerY = (e.clientY / Math.max(1, H) - 0.5) * 2;
        }, { passive: true });

        window.addEventListener('scroll', () => {
            const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
            targetScroll = Math.min(1, Math.max(0, window.scrollY / maxScroll));
        }, { passive: true });

        function updateCam() {
            let fx = cam.targetX - cam.x, fy = cam.targetY - cam.y, fz = cam.targetZ - cam.z;
            const fl = Math.hypot(fx, fy, fz) || 1;
            fx /= fl; fy /= fl; fz /= fl;
            let rx = -fz, ry = 0, rz = fx;
            const rl = Math.hypot(rx, ry, rz) || 1;
            rx /= rl; ry /= rl; rz /= rl;
            const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
            cam.fwdX = fx; cam.fwdY = fy; cam.fwdZ = fz;
            cam.rightX = rx; cam.rightY = ry; cam.rightZ = rz;
            cam.upX = ux; cam.upY = uy; cam.upZ = uz;
            cam.focal = (Math.min(W, H) * 0.92) / Math.tan((cam.fov * 0.5 * Math.PI) / 180);
        }

        function projectPoint(wx, wy, wz) {
            const dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
            const cz = dx * cam.fwdX + dy * cam.fwdY + dz * cam.fwdZ;
            if (cz <= 0.2) return null;
            const cx = dx * cam.rightX + dy * cam.rightY + dz * cam.rightZ;
            const cy = dx * cam.upX + dy * cam.upY + dz * cam.upZ;
            const s = cam.focal / cz;
            return { x: W * 0.5 + cx * s, y: H * 0.5 - cy * s, z: cz, scale: s };
        }

        function projectPolygon(pts3d) {
            const NEAR = 0.25;
            const camPts = pts3d.map(p => {
                const dx = p[0] - cam.x, dy = p[1] - cam.y, dz = p[2] - cam.z;
                return {
                    cx: dx * cam.rightX + dy * cam.rightY + dz * cam.rightZ,
                    cy: dx * cam.upX + dy * cam.upY + dz * cam.upZ,
                    cz: dx * cam.fwdX + dy * cam.fwdY + dz * cam.fwdZ
                };
            });
            const clipped = [];
            for (let i = 0; i < camPts.length; i++) {
                const a = camPts[i], b = camPts[(i + 1) % camPts.length];
                const aIn = a.cz >= NEAR, bIn = b.cz >= NEAR;
                if (aIn) clipped.push(a);
                if (aIn !== bIn) {
                    const t = (NEAR - a.cz) / (b.cz - a.cz);
                    clipped.push({ cx: a.cx + (b.cx - a.cx) * t, cy: a.cy + (b.cy - a.cy) * t, cz: NEAR });
                }
            }
            if (clipped.length < 3) return null;
            let depthSum = 0;
            const pts2d = clipped.map(c => {
                depthSum += c.cz;
                const s = cam.focal / c.cz;
                return [W * 0.5 + c.cx * s, H * 0.5 - c.cy * s];
            });
            return { pts: pts2d, depth: depthSum / clipped.length };
        }

        function drawPoly3D(pts3d, fillStyle, strokeStyle, lineWidth) {
            const proj = projectPolygon(pts3d);
            if (!proj) return;
            ctx.beginPath();
            ctx.moveTo(proj.pts[0][0], proj.pts[0][1]);
            for (let i = 1; i < proj.pts.length; i++) ctx.lineTo(proj.pts[i][0], proj.pts[i][1]);
            ctx.closePath();
            if (fillStyle) { ctx.fillStyle = fillStyle; ctx.fill(); }
            if (strokeStyle) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineWidth || 1; ctx.stroke(); }
        }

        function drawLine3D(p1, p2, strokeStyle, lineWidth, glowColor, glowBlur) {
            const proj = projectPolygon([p1, p2, [p2[0], p2[1] + 0.001, p2[2]]]);
            if (!proj || proj.pts.length < 2) return;
            ctx.save();
            if (glowColor) { ctx.shadowColor = glowColor; ctx.shadowBlur = glowBlur || 14; }
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = lineWidth || 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(proj.pts[0][0], proj.pts[0][1]);
            ctx.lineTo(proj.pts[1][0], proj.pts[1][1]);
            ctx.stroke();
            ctx.restore();
        }

        let lastTime = performance.now();
        let elapsed = 0;

        function renderBg(now) {
            requestAnimationFrame(renderBg);
            const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
            lastTime = now;
            elapsed += dt;

            const damp = 1 - Math.exp(-dt * 4.5);
            smoothPX += (pointerX - smoothPX) * damp;
            smoothPY += (pointerY - smoothPY) * damp;
            prevSmoothScroll = smoothScroll;
            smoothScroll += (targetScroll - smoothScroll) * damp;
            const scrollVel = (smoothScroll - prevSmoothScroll) / dt;

            const orbit = Math.sin(elapsed * 0.22) * 0.28 + smoothPX * 0.34;
            const dist = 12.8 - smoothScroll * 2.2;
            cam.x = Math.sin(orbit) * dist * 0.54;
            cam.z = Math.cos(orbit) * dist - smoothScroll * 1.4;
            cam.y = 2.95 + Math.sin(elapsed * 0.35) * 0.16 - smoothPY * 0.38 + smoothScroll * 0.5;
            cam.targetX = smoothPX * 1.25;
            cam.targetY = 0.92 - smoothPY * 0.28;
            cam.targetZ = -1.5 - smoothScroll * 1.8;
            updateCam();

            const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
            bgGrad.addColorStop(0, '#05080e');
            bgGrad.addColorStop(0.46, '#0b121e');
            bgGrad.addColorStop(0.54, '#090f18');
            bgGrad.addColorStop(1, '#04060a');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, W, H);

            // Back Wall & Mezzanine Catwalk
            drawPoly3D([[-18, 0, -11.5], [18, 0, -11.5], [18, 9.5, -11.5], [-18, 9.5, -11.5]], '#090e17', 'rgba(120, 165, 220, 0.12)', 1);
            drawPoly3D([[-18, 4.6, -11.5], [18, 4.6, -11.5], [18, 4.6, -8.8], [-18, 4.6, -8.8]], '#121926', 'rgba(159, 232, 220, 0.22)', 1.2);
            drawLine3D([-17, 5.45, -8.8], [17, 5.45, -8.8], 'rgba(215, 175, 60, 0.52)', 1.6);

            // Automatic Moving 3D Car Photo Holo-Frames (No text labels; smoked-glass contrast + cyber-brackets)
            const totalSpan = 36.0; // 5 frames * 7.2 spacing
            const autoSlide = elapsed * 1.45;
            const movingFrames = CARS_DATA.map((car, idx) => {
                const rawX = ((idx * 7.2 - autoSlide) % totalSpan + totalSpan) % totalSpan - totalSpan * 0.5;
                const floatY = Math.sin(elapsed * 1.15 + idx * 1.25) * 0.22;
                const waveZ = -10.3 + Math.cos(elapsed * 0.85 + idx * 1.1) * 0.6;
                return { car, idx, bx: rawX, by: 1.15 + floatY, bz: waveZ };
            });

            movingFrames.sort((a, b) => a.bz - b.bz);

            movingFrames.forEach(({ car, idx, bx, by, bz }) => {
                const fw = 2.75;
                const fh = 3.05;
                const topY = by + fh;
                const bev = 0.28;

                // Beveled octagonal dark obsidian frame backing
                drawPoly3D(
                    [
                        [bx - fw + bev, by, bz],
                        [bx + fw - bev, by, bz],
                        [bx + fw, by + bev, bz],
                        [bx + fw, topY - bev, bz],
                        [bx + fw - bev, topY, bz],
                        [bx - fw + bev, topY, bz],
                        [bx - fw, topY - bev, bz],
                        [bx - fw, by + bev, bz]
                    ],
                    'rgba(5, 9, 16, 0.94)',
                    car.accentHex,
                    2.2
                );

                // Project 3D inner corners to draw the full-bleed car photo (no text label)
                const pTL = projectPoint(bx - (fw - 0.14), topY - 0.14, bz + 0.02);
                const pBR = projectPoint(bx + (fw - 0.14), by + 0.14, bz + 0.02);
                const img = loadedCarImages[idx];
                if (pTL && pBR && img && img.complete && img.naturalWidth > 0) {
                    const rx = Math.min(pTL.x, pBR.x);
                    const ry = Math.min(pTL.y, pBR.y);
                    const rw = Math.abs(pBR.x - pTL.x);
                    const rh = Math.abs(pBR.y - pTL.y);
                    if (rw > 10 && rh > 8) {
                        ctx.save();
                        ctx.globalAlpha = 0.68;
                        try { ctx.drawImage(img, rx, ry, rw, rh); } catch (e) {}
                        // Subtle smoked-glass contrast gradient over photo so portfolio text pops cleanly
                        const shadeGrad = ctx.createLinearGradient(rx, ry, rx, ry + rh);
                        shadeGrad.addColorStop(0, 'rgba(4, 7, 14, 0.42)');
                        shadeGrad.addColorStop(0.5, 'rgba(4, 7, 14, 0.12)');
                        shadeGrad.addColorStop(1, 'rgba(4, 7, 14, 0.48)');
                        ctx.fillStyle = shadeGrad;
                        ctx.fillRect(rx, ry, rw, rh);
                        ctx.restore();
                    }
                }

                // Glowing Cyber Corner Brackets & Twin Neon Accent Rails on the Frame
                const cLen = 0.65;
                drawLine3D([bx - fw, topY - cLen, bz + 0.04], [bx - fw, topY, bz + 0.04], '#ffffff', 2.4, car.accentHex, 14);
                drawLine3D([bx - fw, topY, bz + 0.04], [bx - fw + cLen, topY, bz + 0.04], '#ffffff', 2.4, car.accentHex, 14);
                drawLine3D([bx + fw - cLen, topY, bz + 0.04], [bx + fw, topY, bz + 0.04], '#ffffff', 2.4, car.accentHex, 14);
                drawLine3D([bx + fw, topY, bz + 0.04], [bx + fw, topY - cLen, bz + 0.04], '#ffffff', 2.4, car.accentHex, 14);
                drawLine3D([bx - fw, by + cLen, bz + 0.04], [bx - fw, by, bz + 0.04], '#ffffff', 2.4, car.accentHex, 14);
                drawLine3D([bx - fw, by, bz + 0.04], [bx - fw + cLen, by, bz + 0.04], '#ffffff', 2.4, car.accentHex, 14);
                drawLine3D([bx + fw - cLen, by, bz + 0.04], [bx + fw, by, bz + 0.04], '#ffffff', 2.4, car.accentHex, 14);
                drawLine3D([bx + fw, by, bz + 0.04], [bx + fw, by + cLen, bz + 0.04], '#ffffff', 2.4, car.accentHex, 14);
            });

            // Glossy Wet Concrete Showroom Floor
            drawPoly3D([[-22, 0, -11.5], [22, 0, -11.5], [22, 0, 12], [-22, 0, 12]], 'rgba(9, 13, 20, 0.92)');

            // Compute Scroll-Driven Natural Car Positions, Wheel Rotation & Suspension Pitch
            const refFaces = [];
            const worldFaces = [];
            const activeStates = CARS_DATA.map((car, idx) => {
                const dir = idx % 2 === 0 ? 1 : -1;
                const travel = (smoothScroll - 0.2) * 2.6 * dir;
                const cx = car.x + Math.sin(car.yaw) * travel;
                const cz = car.z + Math.cos(car.yaw) * travel;
                const cyaw = car.yaw + Math.sin(smoothScroll * Math.PI * 2 + idx) * 0.14;
                const state = {
                    x: cx,
                    z: cz,
                    yaw: cyaw,
                    pitch: Math.max(-0.04, Math.min(0.04, scrollVel * 0.015 * dir)),
                    wheelSpin: smoothScroll * 18 * dir + elapsed * 0.6,
                    lightsOn: true
                };
                refFaces.push(...buildDynamicCarFaces(car, state, true));
                worldFaces.push(...buildDynamicCarFaces(car, state, false));
                return { car, state };
            });

            // Render Floor Reflections
            const refProj = [];
            for (let i = 0; i < refFaces.length; i++) {
                const f = refFaces[i];
                const p = projectPolygon(f.pts3d);
                if (p) refProj.push({ p, f });
            }
            refProj.sort((a, b) => b.p.depth - a.p.depth);
            for (let i = 0; i < refProj.length; i++) {
                const { p, f } = refProj[i];
                ctx.beginPath();
                ctx.moveTo(p.pts[0][0], p.pts[0][1]);
                for (let j = 1; j < p.pts.length; j++) ctx.lineTo(p.pts[j][0], p.pts[j][1]);
                ctx.closePath();
                ctx.fillStyle = f.fill;
                ctx.fill();
            }

            // Floor Grid, Turntable Ring, Speed Chevrons & Underglow + Volumetric Headlight Cones
            for (let gz = -10; gz <= 10; gz += 2.5) drawLine3D([-18, 0.01, gz], [18, 0.01, gz], 'rgba(160, 195, 235, 0.06)', 1);
            for (let gx = -16; gx <= 16; gx += 3.2) drawLine3D([gx, 0.01, -11.5], [gx, 0.01, 10], 'rgba(160, 195, 235, 0.06)', 1);

            // Illuminated Central Showroom Turntable Ring & Laser Guides
            const ringPts = [];
            for (let r = 0; r < 32; r++) {
                const a = (r / 32) * Math.PI * 2 + elapsed * 0.15;
                ringPts.push([Math.cos(a) * 3.15, 0.015, 1.5 + Math.sin(a) * 3.15]);
            }
            drawPoly3D(ringPts, 'rgba(14, 24, 40, 0.28)', 'rgba(88, 215, 255, 0.45)', 1.5);

            // Animated Neon Speed-Chevron Floor Strips
            for (let cIdx = -2; cIdx <= 2; cIdx++) {
                const cz = ((cIdx * 3.2 + elapsed * 2.2) % 16 + 16) % 16 - 8;
                drawLine3D([-1.4, 0.018, cz], [0, 0.018, cz + 0.65], 'rgba(88, 215, 255, 0.28)', 1.5);
                drawLine3D([ 1.4, 0.018, cz], [0, 0.018, cz + 0.65], 'rgba(88, 215, 255, 0.28)', 1.5);
            }

            activeStates.forEach(({ car, state }) => {
                const c = Math.cos(state.yaw), s = Math.sin(state.yaw);
                drawPoly3D([
                    [state.x + (-1.15 * c - 2.35 * s), 0.02, state.z + (1.15 * s - 2.35 * c)],
                    [state.x + ( 1.15 * c - 2.35 * s), 0.02, state.z + (-1.15 * s - 2.35 * c)],
                    [state.x + ( 1.15 * c + 2.35 * s), 0.02, state.z + (-1.15 * s + 2.35 * c)],
                    [state.x + (-1.15 * c + 2.35 * s), 0.02, state.z + (1.15 * s + 2.35 * c)]
                ], car.underglow);
                drawPoly3D([
                    [state.x + (-0.82 * c + 2.30 * s), 0.03, state.z + ( 0.82 * s + 2.30 * c)],
                    [state.x + ( 0.82 * c + 2.30 * s), 0.03, state.z + (-0.82 * s + 2.30 * c)],
                    [state.x + ( 2.15 * c + 6.40 * s), 0.03, state.z + (-2.15 * s + 6.40 * c)],
                    [state.x + (-2.15 * c + 6.40 * s), 0.03, state.z + ( 2.15 * s + 6.40 * c)]
                ], car.beamColor);

                // Angled NFS-Heat Style Neon Light Portal over each Car Bay
                const Wp = 2.65, Hp = 3.35;
                const pBL = [state.x - (Wp + 0.3) * c, 0.02, state.z + (Wp + 0.3) * s];
                const pTL = [state.x - Wp * c, Hp, state.z + Wp * s];
                const pTR = [state.x + Wp * c, Hp, state.z - Wp * s];
                const pBR = [state.x + (Wp + 0.3) * c, 0.02, state.z - (Wp + 0.3) * s];
                drawLine3D(pBL, pTL, '#f4fbff', 2.8, car.accentHex, 16);
                drawLine3D(pTL, pTR, '#f4fbff', 2.8, car.accentHex, 16);
                drawLine3D(pTR, pBR, '#f4fbff', 2.8, car.accentHex, 16);
            });

            // Overhead Steel Trusses & Neon Shop Lights
            for (let z = -10; z <= 6; z += 4) {
                drawLine3D([-13.5, 0, z], [-13.5, 8.2, z], '#1a2434', 4);
                drawLine3D([ 13.5, 0, z], [ 13.5, 8.2, z], '#1a2434', 4);
                drawLine3D([-13.5, 8.2, z], [13.5, 8.2, z], '#17202e', 3);
                drawLine3D([-7.2, 8.05, z], [-2.2, 8.05, z], '#f2f9ff', 2.6, '#7ce8ff', 15);
                drawLine3D([ 2.2, 8.05, z], [ 7.2, 8.05, z], '#f2f9ff', 2.6, '#7ce8ff', 15);
            }

            // Render Depth-Sorted 3D Cars
            const worldProj = [];
            for (let i = 0; i < worldFaces.length; i++) {
                const f = worldFaces[i];
                const p = projectPolygon(f.pts3d);
                if (p) worldProj.push({ p, f });
            }
            worldProj.sort((a, b) => b.p.depth - a.p.depth);
            for (let i = 0; i < worldProj.length; i++) {
                const { p, f } = worldProj[i];
                ctx.beginPath();
                ctx.moveTo(p.pts[0][0], p.pts[0][1]);
                for (let j = 1; j < p.pts.length; j++) ctx.lineTo(p.pts[j][0], p.pts[j][1]);
                ctx.closePath();
                ctx.fillStyle = f.fill;
                ctx.fill();
                if (f.stroke) {
                    ctx.strokeStyle = f.stroke;
                    ctx.lineWidth = f.lw || 0.85;
                    ctx.stroke();
                }
            }

            // Headlight Lens Flares on the 3D Cars
            activeStates.forEach(({ car, state }) => {
                const c = Math.cos(state.yaw), s = Math.sin(state.yaw);
                [[-0.66, 0.52, 2.28], [0.66, 0.52, 2.28]].forEach(([lx, ly, lz]) => {
                    const wx = state.x + lx * c + lz * s;
                    const wz = state.z - lx * s + lz * c;
                    const pt = projectPoint(wx, ly, wz);
                    if (pt) {
                        const r = Math.max(4, Math.min(20, 105 / pt.z));
                        const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
                        g.addColorStop(0, 'rgba(250, 254, 255, 0.95)');
                        g.addColorStop(0.38, car.underglow);
                        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        ctx.fillStyle = g;
                        ctx.beginPath();
                        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
                        ctx.fill();
                    }
                });
            });
        }
        requestAnimationFrame(renderBg);
    })();

})();
