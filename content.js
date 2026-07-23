// GMK Aberrant Counter - Content Script
// Analyses l'audio YouTube en temps réel via Web Speech API

(function () {
  "use strict";

  // --- Config ---
  const TARGET_WORD = "aberrant";
  const TARGET_WORD_VARIANTS = ["aberrant", "aberrants", "aberrante", "aberrantes"];
  const GMK_CHANNEL_PATTERNS = [/gmk/i, /grand[\s-]?mix[\s-]?kev/i, /kevin[\s-]?de[\s-]?la[\s-]?croix/i];

  // --- State ---
  let count = 0;
  let recognition = null;
  let isListening = false;
  let btn = null;
  let countEl = null;
  let statusDot = null;
  let currentVideoId = null;
  let observerInterval = null;
  let isGMKVideo = false;
  let injected = false;
  let restartTimeout = null;

  // --- Helpers ---

  function getVideoId() {
    const url = new URL(location.href);
    return url.searchParams.get("v");
  }

  function getChannelName() {
    const el =
      document.querySelector("ytd-channel-name yt-formatted-string") ||
      document.querySelector("#channel-name yt-formatted-string") ||
      document.querySelector("ytd-video-owner-renderer #channel-name a");
    return el ? el.textContent.trim() : "";
  }

  function checkIsGMK() {
    const channel = getChannelName();
    return GMK_CHANNEL_PATTERNS.some((p) => p.test(channel));
  }

  function saveCount(videoId, n) {
    try {
      const key = "gmk_aberrant_" + videoId;
      sessionStorage.setItem(key, String(n));
    } catch (_) {}
  }

  function loadCount(videoId) {
    try {
      const key = "gmk_aberrant_" + videoId;
      return parseInt(sessionStorage.getItem(key) || "0", 10);
    } catch (_) {
      return 0;
    }
  }

  // --- UI ---

  function createButton() {
    btn = document.createElement("button");
    btn.id = "gmk-aberrant-btn";
    btn.setAttribute("data-tooltip", "Mots 'aberrant' détectés");

    statusDot = document.createElement("span");
    statusDot.className = "gmk-status";

    const icon = document.createElement("span");
    icon.className = "gmk-icon";
    icon.textContent = "🤯";

    const label = document.createElement("span");
    label.className = "gmk-label";
    label.textContent = "aberrant";

    countEl = document.createElement("span");
    countEl.className = "gmk-count";
    countEl.textContent = "0";

    btn.appendChild(statusDot);
    btn.appendChild(icon);
    btn.appendChild(label);
    btn.appendChild(countEl);

    return btn;
  }

  function updateCount(n, animate) {
    if (!countEl) return;
    countEl.textContent = String(n);
    if (animate) {
      countEl.classList.remove("bump");
      void countEl.offsetWidth; // reflow
      countEl.classList.add("bump");
      setTimeout(() => countEl.classList.remove("bump"), 400);
    }
  }

  function setStatus(state) {
    if (!statusDot) return;
    statusDot.className = "gmk-status " + (state || "");
  }

  function injectButton() {
    if (injected) return;

    // Cherche la barre de contrôle YouTube (right controls)
    const rightControls =
      document.querySelector(".ytp-right-controls") ||
      document.querySelector(".ytp-chrome-controls .ytp-right-controls");

    if (!rightControls) return;

    const existing = document.getElementById("gmk-aberrant-btn");
    if (existing) existing.remove();

    createButton();

    // Insère avant le premier enfant des right controls (bouton settings)
    rightControls.insertBefore(btn, rightControls.firstChild);
    injected = true;
  }

  function removeButton() {
    const existing = document.getElementById("gmk-aberrant-btn");
    if (existing) existing.remove();
    injected = false;
    btn = null;
    countEl = null;
    statusDot = null;
  }

  // --- Speech Recognition ---

  function setupRecognition() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      console.warn("[GMK] Web Speech API non disponible dans ce navigateur.");
      setStatus("error");
      return false;
    }

    if (recognition) {
      try { recognition.abort(); } catch (_) {}
    }

    recognition = new SpeechRecognition();
    recognition.lang = "fr-FR";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      isListening = true;
      setStatus("active");
      console.log("[GMK] Reconnaissance vocale démarrée");
    };

    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];

        for (let j = 0; j < result.length; j++) {
          const transcript = result[j].transcript.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

          if (checkForAberrant(transcript)) {
            if (result.isFinal) {
              incrementCount();
            } else {
              // Highlight immédiat sur les résultats intermédiaires
              // mais on attend la finalisation pour compter pour éviter les doublons
              highlightPending();
            }
          }
        }
      }
    };

    recognition.onerror = (event) => {
      console.warn("[GMK] Erreur reconnaissance:", event.error);
      if (event.error === "not-allowed" || event.error === "service-not-available") {
        setStatus("error");
        isListening = false;
        return;
      }
      // Restart pour les autres erreurs (network, aborted, etc.)
      if (event.error !== "aborted") {
        scheduleRestart(2000);
      }
    };

    recognition.onend = () => {
      isListening = false;
      console.log("[GMK] Reconnaissance vocale terminée");
      // Redémarre automatiquement si la vidéo est en cours
      if (isVideoPlaying() && isGMKVideo) {
        scheduleRestart(500);
      } else {
        setStatus("");
      }
    };

    return true;
  }

  let pendingHighlight = false;
  function highlightPending() {
    if (pendingHighlight) return;
    pendingHighlight = true;
    if (countEl) {
      countEl.style.color = "#ffcc00";
    }
    setTimeout(() => {
      pendingHighlight = false;
      if (countEl) countEl.style.color = "";
    }, 600);
  }

  function checkForAberrant(text) {
    // Détecte le mot et ses variantes
    return TARGET_WORD_VARIANTS.some((variant) => {
      const re = new RegExp("\\b" + variant + "\\b", "i");
      return re.test(text);
    });
  }

  function incrementCount() {
    count++;
    updateCount(count, true);
    saveCount(currentVideoId, count);
    console.log(`[GMK] ABERRANT #${count} détecté !`);
  }

  function scheduleRestart(delay) {
    if (restartTimeout) clearTimeout(restartTimeout);
    restartTimeout = setTimeout(() => {
      if (!isListening && isGMKVideo && isVideoPlaying()) {
        startListening();
      }
    }, delay);
  }

  function isVideoPlaying() {
    const video = document.querySelector("video.html5-main-video");
    return video && !video.paused && !video.ended;
  }

  function startListening() {
    if (isListening || !recognition) return;
    try {
      recognition.start();
    } catch (e) {
      console.warn("[GMK] Impossible de démarrer:", e);
    }
  }

  function stopListening() {
    if (restartTimeout) clearTimeout(restartTimeout);
    if (recognition && isListening) {
      try { recognition.stop(); } catch (_) {}
    }
    isListening = false;
    setStatus("");
  }

  // --- Video event hooks ---

  function attachVideoEvents() {
    const video = document.querySelector("video.html5-main-video");
    if (!video) return;

    video.addEventListener("play", onVideoPlay);
    video.addEventListener("pause", onVideoPause);
    video.addEventListener("ended", onVideoEnd);
  }

  function onVideoPlay() {
    if (!isGMKVideo) return;
    if (!isListening) startListening();
  }

  function onVideoPause() {
    stopListening();
  }

  function onVideoEnd() {
    stopListening();
  }

  // --- Navigation detection (YouTube SPA) ---

  function onVideoChange(videoId) {
    // Reset state pour la nouvelle vidéo
    stopListening();
    currentVideoId = videoId;
    count = loadCount(videoId);

    // Attend que le DOM soit prêt
    setTimeout(() => {
      isGMKVideo = checkIsGMK();
      console.log(`[GMK] Nouvelle vidéo: ${videoId} | GMK: ${isGMKVideo}`);

      if (isGMKVideo) {
        injectButton();
        updateCount(count, false);
        setupRecognition();
        attachVideoEvents();
        if (isVideoPlaying()) startListening();
      } else {
        removeButton();
      }
    }, 1500); // Laisse le temps au DOM de se charger
  }

  // --- Main observer ---

  function init() {
    let lastVideoId = null;

    function checkPage() {
      const videoId = getVideoId();

      if (!videoId) {
        // Pas sur une page vidéo
        if (injected) {
          stopListening();
          removeButton();
        }
        lastVideoId = null;
        return;
      }

      if (videoId !== lastVideoId) {
        lastVideoId = videoId;
        onVideoChange(videoId);
      } else if (isGMKVideo && !injected) {
        // Re-injection si le DOM a été reconstruit
        injectButton();
        updateCount(count, false);
        attachVideoEvents();
      }
    }

    // Interval léger pour détecter les navigations SPA
    observerInterval = setInterval(checkPage, 1000);

    // MutationObserver pour re-injecter le bouton si YouTube reconstruit la barre
    const playerObserver = new MutationObserver(() => {
      if (isGMKVideo && !document.getElementById("gmk-aberrant-btn")) {
        injected = false;
        injectButton();
        updateCount(count, false);
      }
    });

    // Observe les changements dans le player
    function attachPlayerObserver() {
      const player = document.querySelector("#movie_player");
      if (player) {
        playerObserver.observe(player, { childList: true, subtree: true });
      }
    }

    attachPlayerObserver();

    // Ré-attache l'observer si le player est recréé
    setInterval(attachPlayerObserver, 3000);

    // Check initial
    checkPage();
  }

  // Lance quand le DOM est prêt
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
