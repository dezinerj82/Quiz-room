const clientId = "574290651847-gr406870mug7sfhv4oamvjg4jtvdc8l3.apps.googleusercontent.com";
const scopes = "openid email profile https://www.googleapis.com/auth/drive.file";
const storageKey = "quiz-room-google-session-v1";
const frame = document.getElementById("site-frame");
const navigationStage = document.getElementById("navigation-stage");
const loginStage = document.getElementById("loginCard");
const loginButton = document.getElementById("login");
const statusMessage = document.getElementById("status");

let tokenClient;
let accessToken = null;
let tokenExpiresAt = 0;
let signedInUserId = null;
let loginProgress = 0, loginProgressLimit = 0, loginProgressTimer = null;
let loginInFlight = false;

function scaleFrame() {
  const width = parseFloat(getComputedStyle(frame).width);
  const height = parseFloat(getComputedStyle(frame).height);
  // Keep the existing uniform fit within the desktop frame maximum.
  const scale = Math.min(1, window.innerWidth / width, window.innerHeight / height);
  frame.style.setProperty("--scale", String(scale));
  frame.style.visibility = "visible";
}

// Keep Stage 3 exactly one default card gap below the auto-height Stage 2.
function alignStage3() {
  const summary = document.getElementById("subject-summary");
  if (summary.offsetHeight) frame.style.setProperty("--summary-bottom", `${summary.offsetTop + summary.offsetHeight + parseFloat(getComputedStyle(frame).getPropertyValue("--gap"))}px`);
  if (!navigationStage.offsetHeight) return;
  frame.style.setProperty("--stage-2-bottom", `${navigationStage.offsetTop + navigationStage.offsetHeight}px`);
}

function clearSavedLogin() {
  // Remove the legacy cached access token; current sessions are memory-only.
  try { localStorage.removeItem(storageKey); } catch (error) {}
  accessToken = null;
  tokenExpiresAt = 0;
  homeScoresCache = null;
  homeScoresCacheUserId = null;
  homeScoresRequest = null;
  homeScoresVersion += 1;
  renderSubjectSummary();
}

function getSavedLogin() {
  return accessToken && tokenExpiresAt > Date.now() + 60000 ? accessToken : null;
}

function saveLogin(response) {
  const seconds = Number(response.expires_in);
  accessToken = response.access_token;
  tokenExpiresAt = Date.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 3600) * 1000;
}

function paintLoginProgress(){loginButton.style.setProperty('--login-progress',loginProgress.toFixed(2)+'%');}
function setProgress(value){
 statusMessage.classList.remove('error');statusMessage.textContent=value<25?'Connecting to Google…':value<100?'Getting your Quiz Room ready…':'All ready!';
 loginButton.setAttribute('data-saving-fill','');loginButton.setAttribute('aria-busy','true');
 loginProgress=Math.max(loginProgress,value);loginProgressLimit=value>=100?100:value>=55?94:value>=25?54:24;
 paintLoginProgress();
 if(value>=100){clearInterval(loginProgressTimer);loginProgressTimer=null;return;}
 if(loginProgressTimer===null)loginProgressTimer=setInterval(()=>{loginProgress=Math.min(loginProgressLimit,loginProgress+Math.max(.12,(loginProgressLimit-loginProgress)*.09));paintLoginProgress();},100);
}

function resetProgress() {
  clearInterval(loginProgressTimer);
  loginProgressTimer = null;
  loginProgress = 0;
  loginProgressLimit = 0;
  loginButton.style.removeProperty("--login-progress");
  loginButton.removeAttribute("data-saving-fill");
  loginButton.removeAttribute("aria-busy");
}

function showError(message) {
  loginInFlight = false;
  resetProgress();
  statusMessage.classList.add("error");
  statusMessage.textContent = message;
  loginButton.disabled = !tokenClient;
}

function showMainPage() {
  loginStage.hidden = true;
  frame.hidden = false;
  document.getElementById("main-page").hidden = false;
  scaleFrame();
  renderSubjectSummary();
  openHomePage();
  alignStage3();
  statusMessage.textContent = "";
  resetProgress();
}

async function checkGoogleToken(token) {
  const headers = { Authorization: `Bearer ${token}` };
  const [accountResult, driveResult] = await Promise.all([
    fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers }),
    fetch("https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id)", { headers })
  ]);

  if (!accountResult.ok || !driveResult.ok) {
    throw new Error("Google connection failed.");
  }

  const account = await accountResult.json();
  if (!account.sub) {
    throw new Error("Google account could not be confirmed.");
  }
  return account.sub;
}

// Show Home only after the signed-in user's saved quiz results have loaded.
async function prepareHomeAfterLogin(token) {
  const userId = await checkGoogleToken(token);
  setProgress(55);
  const scores = await getHomeScores(token);
  signedInUserId = userId;
  accessToken = token;
  homeScoresCache = scores;
  homeScoresCacheUserId = userId;
}

async function finishLogin(response) {
  if (!loginInFlight) return;
  if (response.error || !response.access_token) {
    showError("Google authorization was not completed.");
    return;
  }
  if (!google.accounts.oauth2.hasGrantedAllScopes(response, ...scopes.split(" "))) {
    showError("Drive permission is required.");
    return;
  }
  setProgress(25);
  try {
    await prepareHomeAfterLogin(response.access_token);
    saveLogin(response);
    if (document.fonts) await document.fonts.ready;
    setProgress(100);
    await new Promise(resolve => setTimeout(resolve, 220));
    showMainPage();
    loginInFlight = false;
  } catch (error) {
    clearSavedLogin();
    signedInUserId = null;
    showError(error?.message || "Could not load Quiz Room. Please try again.");
  }
}

function initializeLogin() {
  if (!window.google?.accounts?.oauth2) {
    showError("Google login could not load. Refresh and try again.");
    return;
  }
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: scopes,
    include_granted_scopes: false,
    callback: finishLogin,
    error_callback: () => {
      if (loginInFlight) showError("Google login was closed or blocked. Try again.");
    }
  });
  loginButton.disabled = false;
}

loginButton.addEventListener("click", () => {
  if (!tokenClient || loginInFlight) return;
  loginInFlight = true;
  loginButton.disabled = true;
  statusMessage.textContent = "";
  setProgress(10);
  try {
    tokenClient.requestAccessToken({ prompt: "select_account" });
  } catch (error) {
    showError("Could not connect to Google. Try again.");
  }
});

document.getElementById("logout").addEventListener("click", () => {
  const previous = accessToken;
  clearSavedLogin();
  signedInUserId = null;
  if (previous && window.google?.accounts?.oauth2) {
    try { google.accounts.oauth2.revoke(previous, () => {}); } catch (error) {}
  }
  window.location.reload();
});

const subjectNavigation = document.getElementById("subject-navigation");
const quizLevels = document.getElementById("quiz-levels");
const quizListTitle = document.getElementById("quiz-list-title");
// Only show subjects and school levels that have quizzes available.
const quizCatalog = [
  { level: "Equation", subject: "Math", name: "Times Tables", open: loadMathQuiz },
  { level: "Primary 3", subject: "Math", name: "Numbers", open: () => loadPM3MathBasics("Numbers") },
  { level: "Primary 3", subject: "Math", name: "Operations", open: () => loadPM3MathBasics("Operations") },
  { level: "Primary 3", subject: "Math", name: "Fractions", open: () => loadPM3MathBasics("Fractions") },
  { level: "Primary 3", subject: "Math", name: "Money", open: () => loadPM3MathBasics("Money") },
  { level: "Primary 3", subject: "Math", name: "Time", open: () => loadPM3MathBasics("Time") },
  { level: "Primary 3", subject: "Math", name: "Measurement", open: () => loadPM3MathBasics("Measurement") },
  { level: "Primary 3", subject: "Math", name: "Shapes", open: () => loadPM3MathBasics("Shapes") },
  { level: "Primary 3", subject: "Math", name: "Coordinates", open: () => loadPM3MathBasics("Coordinates") },
  { level: "Primary 3", subject: "Math", name: "Data", open: () => loadPM3MathBasics("Data") }
];
const homeSubjects = ["Math", "English", "Malay", "Korean", "Science", "History", "Geography"];
// Subject identity is independent of the number of saved results.
// The existing PP group order is the initial assignment; all three views use it.
const subjectGroupOverrides = Object.create(null);
const subjectGroupClasses = ["green", "orange", "pink", "purple", "yellow", ""];
function subjectGroup(subject) {
  if (Number.isInteger(subjectGroupOverrides[subject]) && subjectGroupOverrides[subject]>=1 && subjectGroupOverrides[subject]<=6) return subjectGroupOverrides[subject];
  const names = [...new Set([...homeSubjects, ...quizCatalog.map(q=>q.subject), ...(homeScoresCache||[]).map(r=>r.subject)])];
  return Math.max(0,names.indexOf(subject))%6+1;
}
function scoreLevel(record) {
  if (record.subject==="Math" && record.quiz==="Times Tables" && (typeof record.level!=="string" || !record.level.trim() || record.level.trim()==="Basic")) return "Equation";
  if(typeof record.level==="string" && record.level.trim()) return record.level.trim();
  if (record.subject==="Math" && record.quiz==="Basic Knowledge") return "Primary 3";
  const matches=[...new Set(quizCatalog.filter(q=>q.subject===record.subject && q.name===record.quiz).map(q=>q.level))];
  return matches.length===1 ? matches[0] : "Other";
}
function compareQuizLevels(a,b) {
  return a===b?0:a==="Equation"?-1:b==="Equation"?1:a==="Other"?1:b==="Other"?-1:a.localeCompare(b,"en-GB",{numeric:true});
}
function subjectScoreRecords() {
  return signedInUserId && homeScoresCacheUserId===signedInUserId && Array.isArray(homeScoresCache) ? homeScoresCache : [];
}
function scoreSubjects(records=subjectScoreRecords()) {
  const available=new Set([...quizCatalog.map(q=>q.subject),...records.map(r=>r.subject)]);
  return [...new Set([...homeSubjects,...available])].filter(s=>available.has(s));
}
function groupedScoreRecords(subject,records=subjectScoreRecords()) {
  const groups=new Map();
  for(const record of records){
    if(record.subject!==subject || !Number.isFinite(record.score) || !Number.isFinite(record.total) || record.total<=0 || record.score<0 || record.score>record.total) continue;
    const level=scoreLevel(record);
    if(!groups.has(level)) groups.set(level,[]);
    groups.get(level).push(record);
  }
  return [...groups].sort(([a],[b])=>compareQuizLevels(a,b)).map(([level,rows])=>[level,rows.sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0))]);
}
let homeSubject = "Math";
let homeScores = null;
let homeRun = 0;
// Scores stay in memory for this signed-in user only, never in GitHub or browser storage.
let homeScoresCache = null;
let homeScoresCacheUserId = null;
let homeScoresRequest = null;
let homeScoresVersion = 0;

function quizChoices(key, matches) {
  return [...new Set(quizCatalog.filter(matches).map(quiz => quiz[key]))];
}

let navigationSubject = null;
function renderSubjectNavigation() {
  const names = quizChoices("subject", () => true);
  subjectNavigation.replaceChildren(...names.map(subject => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.subject = subject;
    button.dataset.subjectGroup = String(subjectGroup(subject));
    button.setAttribute("data-shared-text", "");
    button.setAttribute("data-rest-text-pill", "");
    const selected = subject === navigationSubject;
    button.setAttribute("aria-pressed", String(selected));
    const label = document.createElement("span");
    label.className = "shared-focus-text";
    const text = document.createElement("span");
    text.className = "shared-label-text";
    text.textContent = subject;
    label.append(text);
    button.append(label);
    button.addEventListener("click", () => openSubject(subject));
    return button;
  }));
}
function openSubject(subject) {
  navigationSubject = subject;
  renderSubjectNavigation();
  openQuizMenu();
}

let selectedQuizEntry = null;
function renderQuizList() {
  quizListTitle.textContent = navigationSubject || "";
  quizListTitle.closest('#quiz-list').dataset.subjectGroup = String(subjectGroup(navigationSubject));
  quizListTitle.dataset.subjectGroup = String(subjectGroup(navigationSubject));
  const available = quizCatalog.filter(quiz => quiz.subject === navigationSubject);
  const levels = [...new Set(available.map(quiz => quiz.level))].sort(compareQuizLevels);
  const groups = levels.map(level => {
    const group = document.createElement("div");
    group.className = "record-date-group";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "entry-row";
    toggle.dataset.categoryToggle = level;
    toggle.setAttribute("aria-expanded", "true");
    const title = document.createElement("strong");
    title.className = 'marker';
    title.textContent = level;
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.innerHTML = '<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>';
    const rows = document.createElement("div");
    rows.dataset.categoryRows = "";
    toggle.append(title, arrow);
    toggle.addEventListener("click", () => {
      rows.hidden = !rows.hidden;
      toggle.setAttribute("aria-expanded", String(!rows.hidden));
    });
    for (const quiz of available.filter(item => item.level === level)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "entry-row";
      button.setAttribute("aria-pressed", String(quiz === selectedQuizEntry));
      const label = document.createElement("span");
      label.className = "shared-focus-text";
      const text = document.createElement("span");
      text.className = "shared-label-text";
      text.textContent = quiz.name;
      label.append(text);
      button.append(label);
      button.addEventListener("click", () => {
        selectedQuizEntry = quiz;
        quizLevels.querySelectorAll("[aria-pressed]").forEach(row => row.setAttribute("aria-pressed", String(row === button)));
        quiz.open();
      });
      rows.append(button);
    }
    group.append(toggle, rows);
    return group;
  });
  quizLevels.replaceChildren(...groups);
}

const quizContent = document.getElementById("quiz-content");
const quizToolbar = document.getElementById("quiz-toolbar");
const quizCount = document.getElementById("quiz-count");
const quizClock = document.getElementById("quiz-clock");
const quizExitButton = document.getElementById("quiz-exit");
const quizNextButton = document.getElementById("quiz-next");
const quizToolbarName = document.getElementById("quiz-toolbar-name");
const quizToolbarMiddle = document.getElementById("quiz-toolbar-middle");
const quizToolbarActions = document.getElementById("quiz-toolbar-actions");
const quizFinishButton = document.getElementById("quiz-finish");
let quizRenderRun = 0;
let activeQuiz = null;
let quizTimerId = null;
let quizDeadline = 0;
let quizSaving = false;
let matchingCleanup = null;

function stopQuizTimer() {
  if (quizTimerId !== null) {
    clearInterval(quizTimerId);
    quizTimerId = null;
  }
}

const quizLockedControls = new Map();
const quizLockedPanels = new Map();
let quizNavigationObserver = null;
function setStageNavigationDisabled(disabled) {
  const page = document.getElementById("main-page");
  if (!disabled) {
    quizNavigationObserver?.disconnect();
    quizNavigationObserver = null;
    page.removeAttribute("data-quiz-running");
    for (const [control, previous] of quizLockedControls) control.disabled = previous;
    for (const [panel, previous] of quizLockedPanels) panel.inert = previous;
    quizLockedControls.clear();
    quizLockedPanels.clear();
    return;
  }
  page.setAttribute("data-quiz-running", "");
  const lock = () => {
    for (const panel of document.querySelectorAll("#menu-stage, #navigation-stage, #quiz-list, .wallet-dialog")) {
      if (!quizLockedPanels.has(panel)) quizLockedPanels.set(panel, panel.inert);
      if (!panel.inert) panel.inert = true;
      for (const control of panel.querySelectorAll("button, input, select, textarea")) {
        if (!quizLockedControls.has(control)) quizLockedControls.set(control, control.disabled);
        if (!control.disabled) control.disabled = true;
      }
    }
  };
  lock();
  if (!quizNavigationObserver) {
    quizNavigationObserver = new MutationObserver(lock);
    quizNavigationObserver.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:["disabled","inert"]});
  }
}

function resetQuizContent() {
  matchingCleanup?.();
  matchingCleanup = null;
  stopQuizTimer();
  setStageNavigationDisabled(false);
  quizRenderRun += 1;
  activeQuiz = null;
  quizSaving = false;
  quizToolbar.hidden = true;
  quizToolbarMiddle.style.removeProperty("display");
  quizToolbarActions.style.removeProperty("display");
  quizFinishButton.hidden = true;
  quizNextButton.hidden = true;
  quizNextButton.disabled = true;
  quizFinishButton.disabled = false;
  quizFinishButton.textContent = "Finish";
  quizExitButton.disabled = false;
  hideEnglishTooltip();
  quizContent.classList.remove("math-basics-card");
  quizContent.removeAttribute("data-question-id");
  quizContent.removeAttribute("role");
  quizContent.removeAttribute("aria-label");
  quizContent.style.removeProperty("overflow");
  quizContent.style.removeProperty("align-items");
  quizContent.style.removeProperty("flex-wrap");
  quizContent.style.removeProperty("align-content");
  homeRun += 1;
  quizContent.replaceChildren();
  quizContent.scrollTop = 0;
}

function updateQuizProgress() {
  if (!activeQuiz) return;
  const checked = activeQuiz.answers.filter(answer => answer.dataset.checked === "true").length;
  const total = activeQuiz.answers.length;
  quizCount.querySelector("strong").textContent = checked;
  quizCount.querySelector("[data-count-total]").textContent = " / " + total;
  if (activeQuiz.kind === "pm3-basics") {
    const current = activeQuiz.currentIndex;
    const answered = activeQuiz.answers[current].dataset.checked === "true";
    const questionType = activeQuiz.questions[current].type;
    const checking = !answered && ["multiple-choice", "matching", "written-answer"].includes(questionType);
    const nextLabel = checking && questionType !== "multiple-choice" ? "Check" : "Next";
    if (quizNextButton.textContent !== nextLabel) {
      const label = quizNextButton.querySelector(".shared-label-text");
      if (label) label.textContent = nextLabel;
      else quizNextButton.textContent = nextLabel;
    }
    const ready = checking && (questionType === "matching"
      ? quizContent.querySelector(".quiz-matching")?.dataset.ready === "true"
      : questionType === "written-answer"
        ? !!quizContent.querySelector(".quiz-written-answer textarea")?.value.trim()
        : !!quizContent.querySelector(".quiz-choice-answers button[aria-pressed='true']"));
    const finished = checked === total;
    quizNextButton.hidden = activeQuiz.completed || activeQuiz.expired || finished ||
      !(answered || ready);
    quizNextButton.disabled = !answered && !ready;
    quizFinishButton.hidden = activeQuiz.completed || activeQuiz.expired || !finished;
  } else {
    quizNextButton.hidden = true;
    quizFinishButton.hidden = checked !== total || activeQuiz.expired || activeQuiz.completed;
  }
}

function updateQuizClock() {
  if (!activeQuiz || activeQuiz.completed || activeQuiz.expired) return;
  const remaining = Math.max(0, Math.ceil((quizDeadline - Date.now()) / 1000));
  const minutes = Math.floor(remaining / 60), seconds = remaining % 60;
  quizClock.querySelector("strong").textContent = minutes;
  quizClock.querySelector("[data-time-rest]").textContent =
    (minutes === 1 ? " minute " : " minutes ") + seconds + (seconds === 1 ? " second" : " seconds");

  if (remaining === 0) {
    stopQuizTimer();
    activeQuiz.expired = true;
    activeQuiz.answers.forEach(answer => { answer.disabled = true; });
    quizContent.querySelectorAll("button, input, textarea").forEach(control => { control.disabled = true; });
    quizNextButton.hidden = true;
    quizFinishButton.hidden = true;
  }
}

function startQuiz(questions, answers) {
  stopQuizTimer();
  setStageNavigationDisabled(true);
  activeQuiz = {
    questions,
    answers,
    startedAt: new Date().toISOString(),
    completed: false,
    expired: false
  };
  quizToolbar.dataset.subjectGroup = String(subjectGroup(navigationSubject));
  quizToolbar.hidden = false;
  quizToolbarMiddle.style.removeProperty("display");
  quizToolbarActions.style.removeProperty("display");
  quizExitButton.disabled = false;
  quizFinishButton.disabled = false;
  quizFinishButton.textContent = "Finish";
  quizFinishButton.hidden = true;
  quizDeadline = Date.now() + 30 * 60 * 1000;
  updateQuizProgress();
  updateQuizClock();
  quizTimerId = setInterval(updateQuizClock, 1000);
}

async function refreshHomeScores(token, owner = signedInUserId) {
  if (!owner || owner !== signedInUserId || token !== accessToken) return false;
  const version = homeScoresVersion;
  if (homeScoresRequest?.token === token && homeScoresRequest.owner === owner && homeScoresRequest.version === version) {
    return homeScoresRequest.promise;
  }
  const request = { token, owner, version };
  request.promise = (async () => {
    try {
      const scores = await getHomeScores(token);
      if (signedInUserId !== owner || accessToken !== token || homeScoresVersion !== version) return false;
      homeScoresCache = scores;
      homeScoresCacheUserId = owner;
      renderSubjectSummary();
      return true;
    } catch (error) {
      // A history read must not turn a confirmed score save into a failed save.
      return false;
    } finally {
      if (homeScoresRequest === request) homeScoresRequest = null;
    }
  })();
  homeScoresRequest = request;
  return request.promise;
}

function freshScoreToken() {
  const owner = signedInUserId;
  const cached = getSavedLogin();
  if (cached) {
    if (homeScoresCacheUserId === owner && Array.isArray(homeScoresCache)) return Promise.resolve(cached);
    return refreshHomeScores(cached, owner).then(() => {
      if (signedInUserId !== owner || accessToken !== cached) throw new Error("Reconnect using the original Google account.");
      return cached;
    });
  }

  return new Promise((resolve, reject) => {
    if (!window.google || !google.accounts || !google.accounts.oauth2) {
      reject(new Error("Google sign-in unavailable."));
      return;
    }

    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: scopes,
      include_granted_scopes: false,
      callback: async response => {
        if (response.error || !response.access_token ||
            !google.accounts.oauth2.hasGrantedAllScopes(response, ...scopes.split(" "))) {
          reject(new Error("Google sign-in was not completed."));
          return;
        }
        try {
          const userId = await checkGoogleToken(response.access_token);
          if (!owner || userId !== owner || signedInUserId !== owner) throw new Error("Reconnect using the original Google account.");
          saveLogin(response);
          await refreshHomeScores(response.access_token, owner);
          if (signedInUserId !== owner || accessToken !== response.access_token) throw new Error("Reconnect using the original Google account.");
          resolve(response.access_token);
        } catch (error) {
          reject(error);
        }
      },
      error_callback: () => reject(new Error("Google sign-in was not completed."))
    });

    try {
      client.requestAccessToken({ prompt: "", ...(signedInUserId ? { login_hint: signedInUserId } : {}) });
    } catch (error) {
      reject(error);
    }
  });
}

async function scoreDriveRequest(url, token, options = {}) {
  const headers = { Authorization: "Bearer " + token, ...options.headers };
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401 && accessToken === token) clearSavedLogin();
  if (!response.ok) {
    const error = new Error("Google Drive could not save the score.");
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function saveCompletedScore(token, score) {
  // Reserve the Drive file ID once, before any upload. Retain it on retries.
  if (!score.attemptId) {
    const generated = await scoreDriveRequest("https://www.googleapis.com/drive/v3/files/generateIds?count=1&space=drive&type=files", token);
    const id = generated.ids?.[0];
    if (typeof id !== "string" || !id) throw new Error("Google Drive did not reserve a score ID.");
    score.attemptId = id;
  }
  const q = encodeURIComponent(
    "name = 'Quiz Room' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  const found = await scoreDriveRequest(
    "https://www.googleapis.com/drive/v3/files?q=" + q + "&fields=files(id)&pageSize=100",
    token
  );
  let folderId = found.files?.[0]?.id;

  if (!folderId) {
    const created = await scoreDriveRequest(
      "https://www.googleapis.com/drive/v3/files?fields=id",
      token,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Quiz Room",
          mimeType: "application/vnd.google-apps.folder"
        })
      }
    );
    folderId = created.id;
  }

  if (!folderId) throw new Error("Google Drive folder is unavailable.");

  const scoreFolderQuery = encodeURIComponent(
    "name = 'Scores' and '" + folderId +
    "' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  const existingScoreFolders = await scoreDriveRequest(
    "https://www.googleapis.com/drive/v3/files?q=" + scoreFolderQuery +
    "&fields=files(id)&pageSize=100",
    token
  );
  let scoresFolderId = existingScoreFolders.files?.[0]?.id;

  if (!scoresFolderId) {
    const scoreFolder = await scoreDriveRequest(
      "https://www.googleapis.com/drive/v3/files?fields=id",
      token,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Scores",
          mimeType: "application/vnd.google-apps.folder",
          parents: [folderId]
        })
      }
    );
    scoresFolderId = scoreFolder.id;
  }

  if (!scoresFolderId) throw new Error("Google Drive Scores folder is unavailable.");

  const boundary = "quiz_room_" + Date.now() + "_" + Math.floor(Math.random() * 1000000);
  const metadata = {
    id: score.attemptId,
    name: "Math " + score.quiz + " " + score.completedAt.replace(/[:.]/g, "-") + ".json",
    mimeType: "application/json",
    parents: [scoresFolderId]
  };
  const body = [
    "--" + boundary,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(metadata),
    "--" + boundary,
    "Content-Type: application/json",
    "",
    JSON.stringify(score),
    "--" + boundary + "--",
    ""
  ].join("\r\n");

  try {
    const saved = await scoreDriveRequest(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
      token,
      {
        method: "POST",
        headers: { "Content-Type": "multipart/related; boundary=" + boundary },
        body
      }
    );
    if (saved.id !== score.attemptId) throw new Error("Google Drive did not confirm the score ID.");
  } catch (error) {
    if (error.status !== 409) throw error;
    // A retry may conflict because the previous upload actually succeeded.
    // Confirm the original file, its folder and its full score before accepting it.
    const url = "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(score.attemptId);
    const existing = await scoreDriveRequest(url + "?fields=id,parents,trashed", token);
    if (existing.id !== score.attemptId || existing.trashed || !existing.parents?.includes(scoresFolderId)) throw error;
    const stored = await scoreDriveRequest(url + "?alt=media", token);
    if (JSON.stringify(stored) !== JSON.stringify(score)) throw error;
  }
}

function showMathQuizScore(score) {
  const result = document.createElement("div");
  result.className = "math-quiz-score";

  const label = document.createElement("span");
  label.className = "math-quiz-score-heading";
  label.textContent = "Quiz complete";

  const dots = document.createElement("div");
  dots.className = "math-quiz-score-dots";
  dots.setAttribute("aria-hidden", "true");
  for (let index = 0; index < score.total; index++) {
    const dot = document.createElement("span");
    if (index < score.score) dot.className = "is-correct";
    dots.append(dot);
  }

  const value = document.createElement("span");
  value.className = "math-quiz-score-value";
  value.textContent = score.total ? score.score + " / " + score.total : "Review only";

  result.append(label, value);
  if (score.total > 0) {
    const breakdown = document.createElement("span");
    breakdown.textContent = score.score + " correct · " + (score.total - score.score) + " incorrect";
    result.append(dots, breakdown);
  }
  quizContent.classList.remove("math-basics-card");
  quizContent.removeAttribute("data-question-id");
  quizContent.replaceChildren(result);
  quizContent.scrollTop = 0;
}

async function finishMathQuiz() {
  const session = activeQuiz;
  if (!session || session.completed || session.expired || quizSaving ||
      session.answers.some(answer => answer.dataset.checked !== "true")) return;

  quizSaving = true;
  quizNextButton.hidden = true;
  stopQuizTimer();
  quizFinishButton.disabled = true;
  quizFinishButton.textContent = "Finish";
  quizFinishButton.title = "";

  if (!session.finalScore) {
    session.finalScore = {
      subject: "Math",
      quiz: session.quizName || "Times Tables",
      level: scoreLevel({subject:"Math",quiz:session.quizName || "Times Tables"}),
      score: session.answers.filter(answer => answer.dataset.correct === "true").length,
      total: session.answers.filter(answer => answer.dataset.correct !== "ungraded").length,
      questionIds: session.questions.map(question => question.id),
      startedAt: session.startedAt,
      completedAt: new Date().toISOString()
    };
    session.answers.forEach(answer => { answer.readOnly = true; });
    showMathQuizScore(session.finalScore);
  }

  try {
    const token = await freshScoreToken();
    await saveCompletedScore(token, session.finalScore);
    if (activeQuiz !== session) return;
    homeScoresVersion += 1;
    const owner = signedInUserId;
    if (homeScoresCacheUserId !== owner || !Array.isArray(homeScoresCache)) {
      await refreshHomeScores(token, owner);
      if (activeQuiz !== session || signedInUserId !== owner) return;
    }
    if (homeScoresCacheUserId === signedInUserId && Array.isArray(homeScoresCache) &&
        !homeScoresCache.some(record => record.attemptId === session.finalScore.attemptId)) {
      homeScoresCache.push({
        attemptId: session.finalScore.attemptId,
        subject: session.finalScore.subject,
        quiz: session.finalScore.quiz,
        level: session.finalScore.level,
        score: session.finalScore.score,
        total: session.finalScore.total,
        date: session.finalScore.completedAt
      });
    }
    renderSubjectSummary();
    session.completed = true;
    setStageNavigationDisabled(false);
    quizFinishButton.hidden = true;
    quizFinishButton.disabled = true;
    quizExitButton.disabled = false;
  } catch (error) {
    if (activeQuiz !== session) return;
    quizFinishButton.textContent = "Retry save";
    quizFinishButton.disabled = false;
    quizFinishButton.title = "Could not save to Google Drive. Please try again.";
  } finally {
    if (activeQuiz === session) quizSaving = false;
  }
}


/* Home scores use only saved records from the signed-in Google Drive. */
function renderSubjectSummary() {
  const summary = document.getElementById("subject-summary");
  const scores = signedInUserId && homeScoresCacheUserId === signedInUserId && Array.isArray(homeScoresCache) ? homeScoresCache : [];
  const subjects = new Map();
  for (const entry of scores) {
    if (typeof entry.subject !== "string" || !entry.subject.trim() || !Number.isFinite(entry.score) || !Number.isFinite(entry.total) || entry.total <= 0 || entry.score < 0 || entry.score > entry.total) continue;
    const subject = entry.subject.trim();
    const totals = subjects.get(subject) || { score: 0, total: 0 };
    totals.score += entry.score;
    totals.total += entry.total;
    subjects.set(subject, totals);
  }
  const names = [...new Set([...homeSubjects, ...subjects.keys()])].filter(name => subjects.has(name));
  const count = Math.max(5, names.length);
  summary.style.setProperty("--subject-count", String(count));
  const cards = Array.from({length:count}, (_, index) => {
    const name = names[index];
    const totals = subjects.get(name);
    const card = document.createElement("div");
    const group = name ? subjectGroup(name) : index%6+1;
    card.className = ["wallet-card", "wallet-stat", subjectGroupClasses[group-1]].filter(Boolean).join(" ");
    card.dataset.subjectGroup = String(group);
    const label = document.createElement("span");
    label.className = "marker";
    label.textContent = name || "-";
    const value = document.createElement("strong");
    value.textContent = totals ? Math.round(100 * totals.score / totals.total) + "%" : "-";
    card.append(label, value);
    return card;
  });
  summary.replaceChildren(...cards);
  alignStage3();
  document.dispatchEvent(new Event("quiz-scores-updated"));
}

async function getHomeScores(token) {
  const base="https://www.googleapis.com/drive/v3/files";
  const mime="application/vnd.google-apps.folder";
  const lookup=async query => {
    const response=await scoreDriveRequest(base+"?q="+encodeURIComponent(query)+"&fields=files(id)&pageSize=100",token);
    return response.files?.[0]?.id||null;
  };
  const parent=await lookup("name = 'Quiz Room' and mimeType = '"+mime+"' and trashed = false");
  if (!parent) return [];
  const scoreFolder=await lookup("name = 'Scores' and '"+parent+"' in parents and mimeType = '"+mime+"' and trashed = false");
  if (!scoreFolder) return [];

  const query="'"+scoreFolder+"' in parents and mimeType = 'application/json' and trashed = false";
  const files=[];
  let page="";
  do {
    const url=base+"?q="+encodeURIComponent(query)+"&fields="+encodeURIComponent("nextPageToken,files(id,createdTime)")+
      "&pageSize=1000"+(page?"&pageToken="+encodeURIComponent(page):"");
    const response=await scoreDriveRequest(url,token);
    files.push(...(response.files||[]));
    page=response.nextPageToken||"";
  } while(page);

  const items=[];
  for (let offset=0;offset<files.length;offset+=8) {
    const batch=await Promise.all(files.slice(offset,offset+8).map(async file => {
      const score=await scoreDriveRequest(base+"/"+encodeURIComponent(file.id)+"?alt=media",token);
      if (typeof score.subject!=="string" || typeof score.quiz!=="string" ||
          !Number.isFinite(score.score) || !Number.isFinite(score.total) ||
          score.total<=0 || score.score<0 || score.score>score.total) return null;
      return {attemptId:file.id,subject:score.subject,quiz:score.quiz,level:scoreLevel(score),score:score.score,total:score.total,
        date:score.completedAt||file.createdTime||""};
    }));
    items.push(...batch.filter(Boolean));
  }
  return items;
}

function openHomePage() {
  navigationSubject = null;
  renderSubjectNavigation();
  const first = quizChoices("subject", () => true)[0];
  if (first) openSubject(first);
  else { resetQuizContent(); renderQuizList(); }
}

quizExitButton.addEventListener("click", showMathQuizList);
quizFinishButton.addEventListener("click", finishMathQuiz);

function openQuizMenu() {
  selectedQuizEntry = null;
  resetQuizContent();
  renderQuizList();
}

function showMathQuizList() {
  selectedQuizEntry = null;
  resetQuizContent();
  quizLevels.querySelectorAll("[aria-pressed]").forEach(row => row.setAttribute("aria-pressed", "false"));
}

/* Reusable English word explanations; add Malay/Korean entries here later. */
const englishWordMeanings = new Map([["sen", "cent"]]);

function addEnglishWordHints(element, text) {
  const phrase = String(text);
  const words = [...englishWordMeanings.keys()]
    .sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    "(?<![\\p{L}\\p{N}])(" + words.join("|") + ")(?![\\p{L}\\p{N}])", "giu"
  );
  element.replaceChildren(...phrase.split(pattern).map(part => {
    const meaning = englishWordMeanings.get(part.toLowerCase());
    if (!meaning) return document.createTextNode(part);
    const word = document.createElement("span");
    word.className = "foreign-word";
    word.textContent = part;
    word.dataset.englishMeaning = meaning;
    word.tabIndex = 0;
    return word;
  }));
}

let englishTooltip = null;
function hideEnglishTooltip() {
  if (englishTooltip) englishTooltip.style.display = "none";
}
function canShowEnglishTooltip() {
  if (!activeQuiz || !activeQuiz.answers.length) return false;
  const index = activeQuiz.currentIndex;
  return Number.isInteger(index)
    ? activeQuiz.answers[index]?.dataset.checked === "true"
    : activeQuiz.answers.every(answer => answer.dataset.checked === "true");
}
function showEnglishTooltip(word, x, y) {
  if (!word || !canShowEnglishTooltip()) {
    hideEnglishTooltip();
    return;
  }
  if (!englishTooltip) {
    englishTooltip = document.createElement("span");
    englishTooltip.className = "math-quiz-title foreign-translation";
    englishTooltip.setAttribute("role", "tooltip");
    document.body.append(englishTooltip);
  }
  const design = getComputedStyle(document.getElementById("main-page"));
  for (const key of ["--teal","--normal","--design-font","--design-regular-weight","--design-marker-bleed","--design-marker-height","--design-tertiary","--design-green-marker"]) {
    const value = design.getPropertyValue(key).trim();
    if (value) englishTooltip.style.setProperty(key, value);
  }
  englishTooltip.textContent = word.dataset.englishMeaning;
  englishTooltip.style.display = "inline-flex";
  englishTooltip.style.left = Math.max(8, Math.min(x + 18,
    window.innerWidth - englishTooltip.offsetWidth - 8)) + "px";
  englishTooltip.style.top = Math.max(8, Math.min(y - 10,
    window.innerHeight - englishTooltip.offsetHeight - 8)) + "px";
}
quizContent.addEventListener("pointermove", event => {
  const word = event.target.closest?.(".foreign-word");
  showEnglishTooltip(word && quizContent.contains(word) ? word : null,
    event.clientX, event.clientY);
});
quizContent.addEventListener("pointerleave", hideEnglishTooltip);
quizContent.addEventListener("scroll", hideEnglishTooltip);
quizContent.addEventListener("focusin", event => {
  const word = event.target.closest?.(".foreign-word");
  if (!word) return;
  const rect = word.getBoundingClientRect();
  showEnglishTooltip(word, rect.right, rect.top);
});
quizContent.addEventListener("focusout", hideEnglishTooltip);

function createAnswerExplanation(text = "") {
  const pill = document.createElement("div");
  pill.className = "quiz-tip-sheet";
  pill.style.maxWidth = "100%";
  pill.setAttribute("role", "status");
  addEnglishWordHints(pill, text);
  return pill;
}

function textPart(value) {
  const item = document.createElement("span");
  item.textContent = String(value);
  return item;
}

function makeMathQuiz(questions) {
  quizToolbarName.textContent = "Times Tables";
  const quiz = document.createElement("div");
  quiz.className = "math-quiz";
  quiz.dataset.subjectGroup = String(subjectGroup("Math"));

  const grid = document.createElement("div");
  grid.className = "math-quiz-grid";
  const answers = [];
  const tip = document.createElement("section");
  tip.className = "quiz-tip-sheet";
  tip.setAttribute("aria-label", "Tip sheet");
  tip.setAttribute("aria-hidden", "true");
  tip.setAttribute("aria-live", "polite");
  const heading = document.createElement("h4");
  const title = document.createElement("span");
  title.className = "marker";
  title.textContent = "Multiplication";
  heading.append(title);
  const concept = document.createElement("div");
  const groups = document.createElement("div");
  groups.className = "quiz-tip-groups";
  const calculation = document.createElement("strong");
  calculation.className = "quiz-tip-sequence";
  const reason = document.createElement("div");
  tip.append(heading, concept, groups, calculation, reason);
  function revise(question) {
    const {a,b,blank} = question;
    addEnglishWordHints(concept, "Multiplication means adding equal groups. " + a + " × " + b + " means " + a + " groups of " + b + ".");
    groups.replaceChildren();
    for (let i = 0; i < a; i++) {
      const group = document.createElement("div");
      group.className = "quiz-tip-group";
      const dots = document.createElement("div");
      dots.className = "quiz-tip-dots";
      dots.setAttribute("aria-hidden", "true");
      for (let j = 0; j < b; j++) dots.append(document.createElement("span"));
      group.append(dots, textPart(b));
      groups.append(group);
    }
    calculation.textContent = Array(a).fill(b).join(" + ") + " = " + (a * b);
    addEnglishWordHints(reason, "So " + a + " × " + b + " = " + (a * b) + ". The missing number is " + (blank === "a" ? a : b) + ".");
  }
  revise(questions[0]);
  questions.forEach(question => {
    const card = document.createElement("div");
    card.className = "math-quiz-card";
    card.dataset.questionId = question.id;

    const equation = document.createElement("div");
    equation.className = "math-quiz-equation";
    const input = document.createElement("input");
    input.className = "math-quiz-answer";
    input.type = "text";
    input.inputMode = "numeric";
    input.maxLength = 2;
    input.autocomplete = "off";
    input.setAttribute("aria-label", "Missing number in multiplication equation");

    equation.append(
      question.blank === "a" ? input : textPart(question.a),
      textPart("×"),
      question.blank === "b" ? input : textPart(question.b),
      textPart("="),
      textPart(question.a * question.b)
    );

    const mark = document.createElement("span");
    mark.className = "math-quiz-mark";
    mark.setAttribute("role", "status");
    card.append(equation, mark);
    grid.append(card);
    answers.push(input);

    input.addEventListener("input", () => {
      input.dataset.checked = "false";
      input.dataset.correct = "false";
      input.classList.remove("is-right", "is-wrong");
      mark.className = "math-quiz-mark";
      mark.textContent = "";
      mark.removeAttribute("aria-label");
      updateQuizProgress();
    });

    input.addEventListener("keydown", event => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (!activeQuiz || activeQuiz.expired || activeQuiz.completed || quizSaving) return;
      if (!/^\d+$/.test(input.value.trim())) return;

      const correctAnswer = question.blank === "a" ? question.a : question.b;
      const correct = Number(input.value) === correctAnswer;
      const state = correct ? "is-right" : "is-wrong";

      input.dataset.checked = "true";
      input.dataset.correct = String(correct);
      updateQuizProgress();
      input.classList.remove("is-right", "is-wrong");
      input.classList.add(state);
      mark.className = "math-quiz-mark " + state;
      mark.innerHTML = correct ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
      mark.setAttribute("aria-label", correct ? "Correct" : "Incorrect");
      revise(question);
      tip.setAttribute("aria-hidden", "false");

      const current = answers.indexOf(input);
      const next = [...answers.slice(current + 1), ...answers.slice(0, current)]
        .find(answer => answer.dataset.checked !== "true");

      if (next) {
        next.focus({ preventScroll: true });
        next.scrollIntoView({ block: "nearest" });
      } else {
        input.blur();
      }
    });
  });

  const instruction = document.createElement("div");
  instruction.className = "math-basics-question-text";
  instruction.textContent = "Fill in the missing number.";
  const questionPanel = document.createElement("div");
  questionPanel.className = "quiz-question-panel";
  const guide = document.createElement("div");
  guide.className = "quiz-question-guide";
  guide.textContent = "Type your answer and press Enter to check.";
  questionPanel.append(instruction, guide);
  quiz.append(questionPanel, grid, tip);
  quizContent.replaceChildren(quiz);
  quizContent.scrollTop = 0;
  startQuiz(questions, answers);
}

async function loadMathQuiz() {
  resetQuizContent();
  const currentRun = quizRenderRun;

  try {
    const response = await fetch("./id/math-times-tables.json", { cache: "no-store" });
    if (!response.ok) throw new Error("Question IDs are unavailable.");
    const bank = await response.json();
    if (!Array.isArray(bank) || bank.length < 10) throw new Error("Missing questions.");
    if (currentRun !== quizRenderRun) return;

    const shuffled = [...bank];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const pick = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[pick]] = [shuffled[pick], shuffled[index]];
    }
    const usedPairs = new Set();
    const chosen = shuffled.filter(question => {
      const pair = [question.a, question.b].sort((a, b) => a - b).join("-");
      if (usedPairs.has(pair)) return false;
      usedPairs.add(pair);
      return true;
    }).slice(0, 10);
    if (chosen.length !== 10) throw new Error("Missing distinct questions.");
    makeMathQuiz(chosen);
  } catch (error) {
    if (currentRun !== quizRenderRun) return;
    quizContent.textContent = "Math quiz could not load. Please try again.";
  }
}


window.addEventListener("resize", scaleFrame);
new ResizeObserver(alignStage3).observe(navigationStage);
// Clear the previous version's persisted session once on page startup.
clearSavedLogin();
if (document.readyState === "complete") initializeLogin();
else window.addEventListener("load", initializeLogin, { once: true });


/* PM3 Math Basics: independent questions and answer styles; no stage resizing. */
function shufflePM3(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const pick = Math.floor(Math.random() * (index + 1));
    [result[index], result[pick]] = [result[pick], result[index]];
  }
  return result;
}

function selectPM3TopicQuestions(bank, topic) {
  const questions = bank.filter(question => question.topic === topic);
  if (questions.length !== 10 || new Set(questions.map(question => question.id)).size !== 10) {
    throw new Error("Each quiz needs ten unique questions.");
  }
  return shufflePM3(questions);
}

function pm3Shape(shape) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 120 100");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Shape picture");
  let element;
  if (shape === "circle" || shape === "oval") {
    element = document.createElementNS(ns, "ellipse");
    element.setAttribute("cx", "60");
    element.setAttribute("cy", "50");
    element.setAttribute("rx", shape === "circle" ? "40" : "50");
    element.setAttribute("ry", shape === "circle" ? "40" : "28");
  } else if (shape === "square" || shape === "rectangle") {
    element = document.createElementNS(ns, "rect");
    element.setAttribute("x", shape === "square" ? "20" : "8");
    element.setAttribute("y", shape === "square" ? "10" : "22");
    element.setAttribute("width", shape === "square" ? "80" : "104");
    element.setAttribute("height", shape === "square" ? "80" : "56");
  } else {
    const points = {
      triangle: "60,7 114,93 6,93",
      pentagon: "60,5 113,43 93,95 27,95 7,43",
      hexagon: "35,6 85,6 115,50 85,94 35,94 5,50"
    };
    if (!points[shape]) throw new Error("Unknown shape.");
    element = document.createElementNS(ns, "polygon");
    element.setAttribute("points", points[shape]);
  }
  element.setAttribute("fill", "#171717");
  svg.append(element);
  return svg;
}

function pm3AnswerMark() {
  const mark = document.createElement("span");
  mark.className = "math-quiz-mark math-basics-mark";
  mark.setAttribute("role", "status");
  return mark;
}

function pm3SetMark(mark, correct) {
  mark.classList.add(correct ? "is-right" : "is-wrong");
  mark.setAttribute("aria-label", correct ? "Correct" : "Incorrect");
}

function pm3CanAnswer() {
  const session = activeQuiz;
  return !!session && session.kind === "pm3-basics" &&
    !session.completed && !session.expired && !quizSaving &&
    session.answers[session.currentIndex].dataset.checked !== "true";
}

function pm3CommitAnswer(correct) {
  if (!pm3CanAnswer()) return;
  const session = activeQuiz;
  const answer = session.answers[session.currentIndex];
  answer.dataset.checked = "true";
  answer.dataset.correct = correct === null ? "ungraded" : String(correct);
  const tipSheet = quizContent.querySelector(".quiz-tip-sheet");
  if (tipSheet) {
    tipSheet.setAttribute("aria-hidden", "false");
  } else {
    quizContent.append(createAnswerExplanation(session.questions[session.currentIndex].explanation));
  }
  quizContent.querySelectorAll("button, input").forEach(control => {
    control.disabled = true;
  });
  quizContent.querySelectorAll("textarea").forEach(field => { field.readOnly = true; });
  updateQuizProgress();
}

function pm3ChoiceOptions(question, imageOptions) {
  const choices = document.createElement("div");
  const multiple = question.type === "multiple-choice";
  choices.className = imageOptions ? "math-basics-image-options" :
    "quiz-choice-answers";
  const values = question.type === "true-false" ? ["True", "False"] : shufflePM3(question.options);
  for (const value of values) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.value = value;
    if (multiple) button.setAttribute("aria-pressed", "false");
    const mark = pm3AnswerMark();
    if (imageOptions) {
      button.append(pm3Shape(value));
      button.setAttribute("aria-label", "Picture option");
    } else {
      const unit = question.type === "image-question"
        ? question.prompt.includes("sides") ? " sides" : " corners"
        : "";
      {
        const label = document.createElement("span");
        label.className = "shared-focus-text";
        const text = document.createElement("span");
        text.className = "shared-label-text";
        addEnglishWordHints(text, value + unit);
        label.append(text);
        button.append(label);
      }
    }
    button.addEventListener("click", () => {
      if (!pm3CanAnswer()) return;
      if (multiple) {
        button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
        updateQuizProgress();
        return;
      }
      const correct = question.type === "true-false"
        ? value.toLowerCase() === String(question.answer).trim().toLowerCase()
        : value === question.answer;
      button.classList.add(correct ? "is-right" : "is-wrong");
      pm3SetMark(mark, correct);
      mark.innerHTML = correct ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
      pm3CommitAnswer(correct);
    });
    const line = document.createElement("div");
    line.className = "math-basics-option-line";
    line.append(button, mark);
    choices.append(line);
  }
  return choices;
}

function pm3TypingAnswer(question) {
  const row = document.createElement("div");
  row.className = "math-basics-input-row";
  const input = document.createElement("input");
  input.className = "math-quiz-answer math-basics-input";
  input.type = "text";
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.maxLength = 8;
  input.setAttribute("aria-label", "Type your answer and press Enter");
  const mark = pm3AnswerMark();
  input.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (!pm3CanAnswer() || !/^\d+$/.test(input.value.trim())) return;
    const correct = Number(input.value.trim()) === Number(question.answer);
    input.classList.add(correct ? "is-right" : "is-wrong");
    pm3SetMark(mark, correct);
    mark.innerHTML = correct ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    pm3CommitAnswer(correct);
    input.blur();
  });
  row.append(input, mark);
  return row;
}

// Fill-in-blanks: sentence contains [[blank]] for each entry in answer.
// Each answer entry is a string or an array of accepted alternatives.
function pm3FillBlanksAnswer(question) {
  const parts = String(question.sentence || "").split("[[blank]]");
  const expected = question.answer;
  if (!Array.isArray(expected) || !expected.length || parts.length !== expected.length + 1) {
    throw new Error("Fill-in-the-blanks sentence and answers do not match.");
  }
  const sentence = document.createElement("div");
  sentence.className = "quiz-fill-sentence";
  const fields = [], marks = [];
  const normalize = value => String(value).normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
  parts.forEach((part, index) => {
    if (part) {
      const text = document.createElement("span");
      addEnglishWordHints(text, part);
      sentence.append(text);
    }
    if (index >= expected.length) return;
    const alternatives = Array.isArray(expected[index]) ? expected[index] : [expected[index]];
    const length = Math.max(...alternatives.map(value => String(value).length));
    const field = document.createElement("span");
    field.className = "quiz-fill-field";
    field.style.setProperty("--quiz-blank-width", Math.max(4, Math.min(24, length + 2)) + "ch");
    const input = document.createElement("input");
    input.type = "text";
    input.className = "math-quiz-answer";
    input.autocomplete = "off";
    input.setAttribute("aria-label", "Blank " + (index + 1));
    const mark = pm3AnswerMark();
    fields.push(input);
    marks.push(mark);
    input.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      if (!pm3CanAnswer()) return;
      const empty = fields.find(field => !field.value.trim());
      if (empty) { empty.focus(); return; }
      let correct = true;
      fields.forEach((field, i) => {
        const accepted = Array.isArray(expected[i]) ? expected[i] : [expected[i]];
        const matched = accepted.some(value => normalize(value) === normalize(field.value));
        correct = correct && matched;
        pm3SetMark(marks[i], matched);
        marks[i].innerHTML = matched ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
      });
      input.blur();
      pm3CommitAnswer(correct);
    });
    field.append(input, mark);
    sentence.append(field);
  });
  return sentence;
}

// Written answers are ungraded self-review. No keywords, exact-match test or automatic grade.
function pm3WrittenAnswer() {
  const row = document.createElement("div");
  row.className = "quiz-written-answer";
  const input = document.createElement("textarea");
  input.className = "math-quiz-answer";
  input.rows = 2;
  input.spellcheck = false;
  input.setAttribute("aria-label", "Write your answer in your own words");
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = input.scrollHeight + "px";
    updateQuizProgress();
  });
  const mark = document.createElement("span");
  mark.className = "quiz-written-review";
  mark.setAttribute("role", "status");
  row.append(input, mark);
  row.checkAnswer = () => {
    if (!pm3CanAnswer() || !input.value.trim()) return;
    input.readOnly = true;
    mark.textContent = "Review";
    pm3CommitAnswer(null);
    input.blur();
  };
  return row;
}

function pm3SortAnswer(question) {
  const region = document.createElement("div");
  region.className = "math-basics-sort";
  const source = document.createElement("div");
  source.className = "math-basics-source-row";
  const targetRow = document.createElement("div");
  targetRow.className = "math-basics-target-row";
  const targets = document.createElement("div");
  targets.className = "math-basics-source-row";
  const mark = pm3AnswerMark();
  targetRow.append(targets, mark);
  region.append(source, targetRow);
  const order = shufflePM3(question.values);
  if (order.every((value, index) => value === question.answer[index])) {
    order.push(order.shift()); // The starting pieces must not already be solved.
  }
  region.style.setProperty("--quiz-sort-columns", String(question.answer.length));
  const placed = Array(question.answer.length).fill(null);

  function place(value, index) {
    if (!pm3CanAnswer() || !question.values.includes(value)) return;
    if (index < 0 || index >= placed.length) return;
    const old = placed.indexOf(value);
    if (old === index) return;
    const replaced = placed[index];
    placed[index] = value;
    if (old >= 0) placed[old] = replaced;
    draw();
    if (placed.every(item => item !== null)) {
      const correct = placed.every((item, i) => item === question.answer[i]);
      targets.querySelectorAll("button").forEach((button, i) => {
        button.classList.add(placed[i] === question.answer[i] ? "is-right" : "is-wrong");
      });
      pm3SetMark(mark, correct);
      mark.innerHTML = correct ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
      pm3CommitAnswer(correct);
    }
  }

  function remove(index) {
    if (!pm3CanAnswer()) return;
    placed[index] = null;
    draw();
  }

  function enableDrag(button, value) {
    button.draggable = true;
    button.addEventListener("dragstart", event => {
      if (!pm3CanAnswer()) { event.preventDefault(); return; }
      event.dataTransfer.setData("text/plain", value);
      event.dataTransfer.effectAllowed = "move";
      // Read the existing B1 paint rather than reproducing its dimensions.
      button.classList.add("math-basics-dragging");
      if (event.dataTransfer.setDragImage) {
        const label = button.querySelector(".shared-focus-text");
        if (label) {
          const paint = getComputedStyle(label, "::before");
          const theme = getComputedStyle(label);
          const pillWidth = parseFloat(paint.width);
          const pillHeight = parseFloat(paint.height);
          if (pillWidth > 0 && pillHeight > 0) {
            const width = Math.ceil(Math.max(button.offsetWidth, pillWidth));
            const height = Math.ceil(Math.max(button.offsetHeight, pillHeight));
            const canvas = document.createElement("canvas");
            canvas.width = width * 2;
            canvas.height = height * 2;
            const context = canvas.getContext("2d");
            if (context) {
              context.scale(2, 2);
              context.fillStyle = paint.backgroundColor;
              context.beginPath();
              context.roundRect((width-pillWidth)/2, (height-pillHeight)/2, pillWidth, pillHeight, pillHeight/2);
              context.fill();
              context.fillStyle = theme.color;
              context.font = theme.font || (theme.fontWeight + " " + theme.fontSize + " " + theme.fontFamily);
              context.textAlign = "center";
              context.textBaseline = "middle";
              context.fillText(String(value), width / 2, height / 2);
              event.dataTransfer.setDragImage(canvas, width / 2, height / 2);
            }
          }
        }
      }
    });
    button.addEventListener("dragend", () => {
      button.classList.remove("math-basics-dragging");
      targets.querySelectorAll(".math-basics-drag-over").forEach(slot => slot.classList.remove("math-basics-drag-over"));
    });
  }

  function draw() {
    source.replaceChildren();
    targets.replaceChildren();
    for (const value of order) {
      const button = document.createElement("button");
      button.type = "button";
      const label = document.createElement("span");
      label.className = "shared-focus-text";
      const text = document.createElement("span");
      text.className = "shared-label-text";
      addEnglishWordHints(text, value);
      label.append(text);
      button.append(label);
      const used = placed.includes(value);
      button.className = used ? "math-basics-used" : "";
      button.disabled = used;
      if (!used) {
        enableDrag(button, value);
        button.addEventListener("click", () => {
          const empty = placed.indexOf(null);
          if (empty !== -1) place(value, empty);
        });
      }
      source.append(button);
    }
    placed.forEach((value, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "math-basics-slot" + (value === null ? "" : " is-filled");
      if (value !== null) {
        const label = document.createElement("span");
        label.className = "shared-focus-text";
        const text = document.createElement("span");
        text.className = "shared-label-text";
        addEnglishWordHints(text, value);
        label.append(text);
        button.append(label);
      }
      button.setAttribute("aria-label",
        value === null ? "Empty answer place " + (index + 1) :
          "Number " + value + " in place " + (index + 1) + ". Click to remove.");
      if (value !== null) {
        enableDrag(button, value);
        button.addEventListener("click", () => remove(index));
      }
      button.addEventListener("dragover", event => {
        if (!pm3CanAnswer()) return;
        event.preventDefault();
        button.classList.add("math-basics-drag-over");
      });
      button.addEventListener("dragleave", () => {
        button.classList.remove("math-basics-drag-over");
      });
      button.addEventListener("drop", event => {
        event.preventDefault();
        const dropped = event.dataTransfer.getData("text/plain");
        place(dropped, index);
      });
      targets.append(button);
    });
  }
  source.addEventListener("dragover", event => event.preventDefault());
  source.addEventListener("drop", event => {
    event.preventDefault();
    const value = event.dataTransfer.getData("text/plain");
    const index = placed.indexOf(value);
    if (index !== -1) remove(index);
  });
  draw();
  return region;
}

// Matching pairs use {left: string or {shape: "triangle"}, right: string or {shape: "triangle"}}.
function pm3MatchingAnswer(question) {
  const pairs = question.pairs;
  if (!Array.isArray(pairs) || pairs.length < 2) throw new Error("Matching pairs are missing.");
  const area = document.createElement("div");
  area.className = "quiz-matching";
  area.dataset.ready = "false";
  area.style.setProperty("--quiz-match-rows", String(pairs.length));
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.classList.add("quiz-match-lines");
  svg.setAttribute("aria-hidden", "true");
  const defs = document.createElementNS(ns, "defs");
  const group = document.createElementNS(ns, "g");
  for (const state of ["pending", "correct", "incorrect"]) {
    const marker = document.createElementNS(ns, "marker");
    marker.setAttribute("id", "quiz-match-arrow-" + state);
    marker.setAttribute("viewBox", "0 0 10 10");
    marker.setAttribute("refX", "9");
    marker.setAttribute("refY", "5");
    marker.setAttribute("markerWidth", "5");
    marker.setAttribute("markerHeight", "5");
    marker.setAttribute("orient", "auto");
    const arrow = document.createElementNS(ns, "path");
    arrow.setAttribute("d", "M0 0 L10 5 L0 10 Z");
    arrow.setAttribute("class", "quiz-match-arrow " + state);
    marker.append(arrow);
    defs.append(marker);
  }
  svg.append(defs, group);
  const connections = new Map();
  const leftCells = [], rightCells = [];
  let selected = null, submitted = false;
  function draw() {
    const bounds = area.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const width = area.clientWidth, height = area.clientHeight;
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    function point(cell) {
      const rect = cell.querySelector(".quiz-match-anchor").getBoundingClientRect();
      return [(rect.left + rect.width / 2 - bounds.left) * width / bounds.width,
        (rect.top + rect.height / 2 - bounds.top) * height / bounds.height];
    }
    function connectLine(left, right, state) {
      const [x,y] = point(leftCells[left]), [u,v] = point(rightCells[right]);
      const line = document.createElementNS(ns, "path");
      line.setAttribute("d", "M" + x + " " + y + " L" + u + " " + v);
      line.setAttribute("class", "quiz-match-line " + state);
      line.setAttribute("marker-end", "url(#quiz-match-arrow-" + state + ")");
      group.append(line);
    }
    group.replaceChildren();
    if (submitted) {
      for (const [left,right] of connections) if (left !== right) connectLine(left,right,"incorrect");
      for (let i=0; i<pairs.length; i++) connectLine(i,i,"correct");
    } else {
      for (const [left,right] of connections) connectLine(left,right,"pending");
    }
  }
  function select(i) {
    if (!pm3CanAnswer() || submitted) return;
    selected = i;
    leftCells.forEach((cell,index) => cell.querySelector("button").setAttribute("aria-pressed", String(index===i)));
  }
  function connect(i) {
    if (!pm3CanAnswer() || submitted || selected === null) return;
    // Each target belongs to one connection. Reassigning it frees the old source.
    for (const [left,right] of connections) if (right === i && left !== selected) connections.delete(left);
    connections.set(selected,i);
    selected = null;
    leftCells.forEach(cell => cell.querySelector("button").setAttribute("aria-pressed","false"));
    area.dataset.ready = String(connections.size === pairs.length);
    draw();
    updateQuizProgress();
  }
  function makeCell(side, index, row) {
    const cell = document.createElement("div");
    cell.className = "quiz-match-cell " + side;
    cell.style.gridRow = String(row+1);
    const button = document.createElement("button");
    button.type = "button";
    const value = pairs[index][side];
    if (value && typeof value === "object" && value.shape) {
      button.append(pm3Shape(value.shape));
      button.setAttribute("aria-label", (side === "left" ? "Left" : "Right") + " picture " + (row+1));
    } else {
      const label = document.createElement("span");
      label.className = "shared-focus-text";
      const text = document.createElement("span");
      text.className = "shared-label-text";
      addEnglishWordHints(text, String(value));
      label.append(text);
      button.append(label);
    }
    const anchor = document.createElement("span");
    anchor.className = "quiz-match-anchor";
    anchor.setAttribute("aria-hidden","true");
    cell.append(button,anchor);
    if (side === "left") {
      button.setAttribute("aria-pressed","false");
      button.draggable = true;
      button.addEventListener("click", () => select(index));
      button.addEventListener("dragstart", event => {
        if (!pm3CanAnswer() || submitted) { event.preventDefault(); return; }
        select(index);
        event.dataTransfer.setData("application/x-quiz-match", String(index));
        event.dataTransfer.effectAllowed = "link";
      });
      leftCells[index] = cell;
    } else {
      button.addEventListener("click", () => connect(index));
      cell.addEventListener("dragover", event => {
        if (!pm3CanAnswer() || submitted || selected === null || !Array.from(event.dataTransfer.types).includes("application/x-quiz-match")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "link";
        cell.classList.add("drop-hover");
      });
      cell.addEventListener("dragleave", () => cell.classList.remove("drop-hover"));
      cell.addEventListener("drop", event => {
        cell.classList.remove("drop-hover");
        if (!pm3CanAnswer() || submitted) return;
        const raw = event.dataTransfer.getData("application/x-quiz-match");
        if (!/^\d+$/.test(raw) || Number(raw) >= pairs.length) return;
        event.preventDefault();
        select(Number(raw));
        connect(index);
      });
      rightCells[index] = cell;
    }
    area.append(cell);
  }
  pairs.forEach((_,i) => makeCell("left",i,i));
  shufflePM3(pairs.map((_,i)=>i)).forEach((i,row)=>makeCell("right",i,row));
  area.append(svg);
  area.checkAnswer = () => {
    if (!pm3CanAnswer() || submitted || connections.size !== pairs.length) return;
    submitted = true;
    const correct = [...connections].every(([left,right]) => left === right);
    area.querySelectorAll("button").forEach(button => {
      button.draggable = false;
      button.removeAttribute("aria-pressed");
    });
    draw();
    pm3CommitAnswer(correct);
  };
  const observer = new ResizeObserver(draw);
  observer.observe(area);
  matchingCleanup = () => observer.disconnect();
  return area;
}

// Shared three-panel question form. Other answer types can opt into this layout.
// Tip sheet rule for every subject: explain the concept in simple, child-friendly words,
// show a short worked example or useful visual, then explain why the answer is correct.
// Revision, not merely an answer key. Keep it concise, clear and specific to the question.
// All future quiz banks use tip.title, tip.concept, tip.visual and tip.example.
// A tip teaches the concept with a meaningful diagram, worked steps and the reason,
// using the shared tip sheet and subject colours. Keep questions and scoring separate.
function quizTipVisual(spec) {
  if (!Array.isArray(spec)) return null;
  const [kind, a, b, c] = spec;
  const ns = "http://www.w3.org/2000/svg";
  const el = (tag, attrs={}, content) => {
    const n=document.createElementNS(ns,tag);
    for (const [key,value] of Object.entries(attrs)) n.setAttribute(key,String(value));
    if(content!==undefined)n.textContent=String(content);
    return n;
  };
  const ink="var(--teal)", accent="var(--accent,var(--design-green))", tint="var(--subject-colour,var(--marker))", muted="var(--design-field-border)";
  const row=document.createElement("div");
  row.className="quiz-tip-figure";
  const svg=el("svg",{viewBox:"0 0 170 120",role:"img","aria-label":JSON.stringify(spec.slice(1))});
  const g=el("g",{fill:"none",stroke:"none"});
  svg.append(g);
  const add=(tag,attrs,value)=>g.append(el(tag,attrs,value));
  // The SVG viewBox is scaled by the shared Normal font (8 internal units per label).
  const label=(x,y,value,anchor="middle")=>add("text",{x,y,fill:ink,stroke:"none","font-size":8,"text-anchor":anchor},value);
  const line=(x1,y1,x2,y2,stroke=accent,extra={})=>add("line",{x1,y1,x2,y2,stroke,"stroke-width":1,...extra});
  const rect=(x,y,width,height,fill=tint,extra={})=>add("rect",{x,y,width,height,fill,stroke:accent,"stroke-width":0.8,...extra});
  if(kind==="steps"){
    const flow=document.createElement("div");flow.className="quiz-tip-sequence";
    a.forEach((v,i)=>{if(i)flow.append(textPart("→"));const n=document.createElement("strong");addEnglishWordHints(n,v);flow.append(n);});
    return flow;
  }
  if(kind==="place"){
    const table=document.createElement("div");table.className="quiz-tip-values";
    const titles=b?["Ringgit","Tenths","Hundredths","Amount"]:["Thousands","Hundreds","Tens","Ones"];
    titles.forEach((name,i)=>{const cell=document.createElement("div");cell.append(textPart(name));a.forEach(v=>{const n=document.createElement("strong");const s=String(v);n.textContent=b?(i===0?s.split(".")[0]:i===3?s:s.split(".")[1]?.[i-1]||"0"):s.replace(/,/g,"").padStart(4,"0")[i];cell.append(n);});table.append(cell);});return table;
  }
  if(kind==="groups"){
    const groups=document.createElement("div");groups.className="quiz-tip-groups";
    for(let i=0;i<a;i++){const group=document.createElement("div");group.className="quiz-tip-group";const dots=document.createElement("div");dots.className="quiz-tip-dots";dots.setAttribute("aria-hidden","true");for(let j=0;j<b;j++){const dot=document.createElement("span");if(c&&i<c){dot.style.background="transparent";dot.style.borderColor="var(--design-pending)";}dots.append(dot);}group.append(dots,textPart(c&&i<c?"Used "+b:b));groups.append(group);}return groups;
  }
  if(kind==="bars"){
    const max=Math.max(...b,1), h=Math.min(17,88/a.length);
    a.forEach((v,i)=>{const y=8+i*(h+9);label(48,y+h*.72,v,"end");rect(54,y,b[i]/max*83,h);label(58+b[i]/max*83,y+h*.72,b[i],"start");});
  } else if(kind==="parts"){
    const total=a.reduce((sum,v)=>sum+v,0);let x=8;
    a.forEach((v,i)=>{const w=154*v/total;rect(x,40,w,23,i%2?tint:"var(--design-card,var(--paper))");label(x+w/2,54,v);x+=w;});
    label(85,25,c);b.forEach((v,i)=>label(85,78+i*13,v));
  } else if(kind==="fraction"){
    const n=a.length,w=154/n;
    a.forEach(([num,den,name],i)=>{const x=8+i*w;const r=Math.min(25,w*.40),cx=x+w/2,cy=46;
      if(den<=10){add("circle",{cx,cy,r,fill:"var(--paper)",stroke:accent});if(num===den){add("circle",{cx,cy,r,fill:tint,stroke:accent});}else if(num>0){const t=2*Math.PI*num/den-Math.PI/2;add("path",{d:"M "+cx+" "+cy+" L "+cx+" "+(cy-r)+" A "+r+" "+r+" 0 "+(num/den>.5?1:0)+" 1 "+(cx+r*Math.cos(t))+" "+(cy+r*Math.sin(t))+" Z",fill:tint,stroke:accent});}for(let j=0;j<den;j++){const t=2*Math.PI*j/den-Math.PI/2;line(cx,cy,cx+r*Math.cos(t),cy+r*Math.sin(t));}}
      else {const side=Math.min(29,w*.76),d=side/10;for(let j=0;j<100;j++)rect(cx-side/2+j%10*d,cy-side/2+Math.floor(j/10)*d,d,d,j<num?tint:"var(--paper)",{"stroke-width":.25});}
      label(cx,82,name);if(den<=10)label(cx,95,num+" / "+den);
    });
  } else if(kind==="line"){
    const min=a[0],max=a[a.length-1];line(12,55,158,55);a.forEach((v,i)=>{const x=12+(v-min)/(max-min)*146;line(x,49,x,61);label(x,i%2?39:76,b[i]);if(i===1)add("circle",{cx:x,cy:55,r:3,fill:tint,stroke:accent});});
  } else if(kind==="clock"){
    const w=164/a.length,r=Math.min(25,w*.38);
    a.forEach(([h,m,name],i)=>{const cx=3+w*(i+.5),cy=45;add("circle",{cx,cy,r,fill:"var(--paper)",stroke:accent});for(let j=0;j<12;j++){const t=j*Math.PI/6;line(cx+(r-3)*Math.sin(t),cy-(r-3)*Math.cos(t),cx+r*Math.sin(t),cy-r*Math.cos(t));}for(const [v,len] of [[(h%12+m/60)/12,r*.52],[m/60,r*.82]]){const t=v*2*Math.PI;line(cx,cy,cx+len*Math.sin(t),cy-len*Math.cos(t),ink,{"stroke-width":1.6,"stroke-linecap":"round"});}label(cx,cy-r-3,"12");label(cx,cy+r+13,name);});
  } else if(kind==="ruler"){
    rect(8,42,150,20,"var(--paper)");for(let i=0;i<=a;i++){const x=8+150*i/a;line(x,42,x,i%5===0?52:48);if(i%5===0)label(x,74,i);}line(8,31,158,31,ink,{"stroke-width":5,"stroke-linecap":"round"});label(83,20,"15 cm");
  } else if(kind==="points"){
    const mx=Math.max(5,...a.map(p=>p[0])),my=Math.max(5,...a.map(p=>p[1])),s=Math.min(18,115/mx,85/my),ox=24,oy=100;
    for(let i=0;i<=mx;i++){line(ox+i*s,oy,ox+i*s,oy-my*s,muted);label(ox+i*s,oy+11,i);}
    for(let i=0;i<=my;i++){line(ox,oy-i*s,ox+mx*s,oy-i*s,muted);if(i)label(ox-6,oy-i*s+3,i,"end");}
    line(ox,oy,ox+mx*s+4,oy,ink);line(ox,oy,ox,oy-my*s-4,ink);
    a.forEach(([x,y])=>{const px=ox+x*s,py=oy-y*s;if(b){line(ox,oy,px,oy,accent,{"stroke-width":2});line(px,oy,px,py,accent,{"stroke-width":2,"stroke-dasharray":"3 2"});}add("circle",{cx:px,cy:py,r:3,fill:tint,stroke:accent});});
    label(ox+mx*s+8,oy+3,"x");label(ox,oy-my*s-7,"y");
  } else return null;
  row.append(svg);return row;
}
function createQuizQuestionForm(question, prompt, answers) {
  const form = document.createElement("div");
  form.className = "quiz-question-form";
  form.dataset.subjectGroup = String(subjectGroup(navigationSubject || "Math"));
  const tip = document.createElement("section");
  tip.className = "quiz-tip-sheet";
  tip.setAttribute("aria-label", "Tip sheet");
  tip.setAttribute("aria-hidden", "true");
  tip.setAttribute("aria-live", "polite");
  const heading = document.createElement("h4");
  const title = document.createElement("span");
  title.className = "marker";
  const placeValue = /^Which number has \d+ thousands, \d+ hundreds and \d+ ones\?$/.test(question.prompt)
    && /^\d,\d{3}$/.test(question.answer);
  const additionExample = question.type === "typing" && question.prompt === "What is 300 more than 2,400?" && question.answer === "2700";
  const numberOrderExample = question.type === "sort" && question.prompt === "Order the numbers from smallest to biggest."
    && question.answer.every(value => /^\d[\d,]*$/.test(value));
  const revisionShape = question.type === "image-question" ? question.image : question.type === "image-choice" ? question.answer : null;
  const shapeFacts = revisionShape ? {
    triangle: {title:"Triangles", sides:3, corners:3, concept:"A triangle is a flat shape with three straight sides and three corners."},
    square: {title:"Squares", sides:4, corners:4, concept:"A square has four equal straight sides and four square corners."},
    rectangle: {title:"Rectangles", sides:4, corners:4, concept:"A rectangle has four straight sides and four square corners. Opposite sides are the same length."},
    pentagon: {title:"Pentagons", sides:5, corners:5, concept:"A pentagon is a flat shape with five straight sides and five corners."},
    hexagon: {title:"Hexagons", sides:6, corners:6, concept:"A hexagon is a flat shape with six straight sides and six corners."},
    circle: {title:"Circles", sides:0, corners:0, concept:"A circle has one continuous curved edge. There are no straight sides or corners."}
  }[revisionShape] : null;
  const revision = question.tip;
  function workedExample(text) {
    const numbers = question.topic === "Numbers";
    const example = document.createElement("strong");
    if (numbers) example.className = "quiz-tip-sequence";
    addEnglishWordHints(example, text);
    tip.append(example);
  }
  title.textContent = revision?.title || (placeValue ? "Place Value" : additionExample ? "Addition" : numberOrderExample ? "Number Order" : shapeFacts ? shapeFacts.title : question.topic);
  heading.append(title);
  const explanation = document.createElement("div");
  addEnglishWordHints(explanation, question.explanation);
  tip.append(heading);
  if (revision?.concept) {
    const concept = document.createElement("div");
    addEnglishWordHints(concept, revision.concept);
    tip.append(concept);
  }
  if (placeValue) {
    const concept = document.createElement("div");
    addEnglishWordHints(concept, "Each digit has a value depending on its position.");
    const table = document.createElement("div");
    table.className = "quiz-tip-values";
    const digits = question.answer.replace(",", "").split("");
    ["Thousands", "Hundreds", "Tens", "Ones"].forEach((label, i) => {
      const cell = document.createElement("div");
      const name = document.createElement("span");
      addEnglishWordHints(name, label);
      const digit = document.createElement("strong");
      digit.textContent = digits[i];
      cell.append(name, digit);
      table.append(cell);
    });
    if (!revision?.concept) tip.append(concept);
    tip.append(table);
    const equation = digits.map((digit, i) => (Number(digit) * 10 ** (3 - i)).toLocaleString("en-GB")).join(" + ") + " = " + question.answer;
    if (revision?.concept) {
      workedExample(equation);
    } else explanation.textContent = equation;
  }
  if (additionExample && question.topic === "Numbers") {
    workedExample("2,400 + 300 = 2,700");
  } else if (additionExample) {
    const concept = document.createElement("div");
    addEnglishWordHints(concept, "Adding 300 means increasing the number by three hundreds.");
    const calculation = document.createElement("strong");
    calculation.className = "quiz-tip-calculation";
    for (const value of ["2,400", "+", "300", "=", "2,700"]) {
      const part = document.createElement(value === "2,700" ? "strong" : "span");
      part.textContent = value;
      calculation.append(part);
    }
    if (!revision?.concept) tip.append(concept);
    tip.append(calculation);
    if (!revision?.concept) addEnglishWordHints(explanation, "The thousands, tens and ones remain unchanged.");
  }
  if (numberOrderExample && question.topic === "Numbers") {
    workedExample(question.answer.join(" < "));
  } else if (numberOrderExample) {
    const concept = document.createElement("div");
    addEnglishWordHints(concept, "Compare the digits from left to right, starting with the thousands.");
    const sequence = document.createElement("strong");
    sequence.className = "quiz-tip-sequence";
    question.answer.forEach((value, index) => {
      if (index) sequence.append(textPart("<"));
      sequence.append(textPart(value));
    });
    if (!revision?.concept) tip.append(concept);
    tip.append(sequence);
    if (!revision?.concept) addEnglishWordHints(explanation, "When the thousands are the same, compare the hundreds, then the tens and ones.");
  }
  if (shapeFacts) {
    const concept = document.createElement("div");
    addEnglishWordHints(concept, shapeFacts.concept);
    const row = document.createElement("div");
    row.className = "quiz-tip-figure";
    const figure = pm3Shape(revisionShape);
    figure.setAttribute("viewBox", "-22 -18 164 136");
    figure.setAttribute("aria-label", shapeFacts.title + ": " + shapeFacts.corners + " corners");
    const ns = "http://www.w3.org/2000/svg";
    const shape = figure.firstElementChild;
    let points = [];
    if (shape.tagName.toLowerCase() === "polygon") {
      points = shape.getAttribute("points").split(/\s+/).map(pair => pair.split(",").map(Number));
    } else if (shape.tagName.toLowerCase() === "rect") {
      const x = Number(shape.getAttribute("x")), y = Number(shape.getAttribute("y"));
      const w = Number(shape.getAttribute("width")), h = Number(shape.getAttribute("height"));
      points = [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
    }
    const corners = document.createElementNS(ns, "g");
    corners.classList.add("quiz-shape-corners");
    const labels = document.createElementNS(ns, "g");
    labels.classList.add("quiz-shape-labels");
    points.forEach(([x,y], i) => {
      const dot = document.createElementNS(ns, "circle");
      dot.setAttribute("cx", x); dot.setAttribute("cy", y); dot.setAttribute("r", "2.5");
      corners.append(dot);
      const [nx,ny] = points[(i+1)%points.length];
      const mx=(x+nx)/2, my=(y+ny)/2;
      const dx=mx-60,dy=my-50,d=Math.hypot(dx,dy)||1;
      const label = document.createElementNS(ns, "text");
      label.setAttribute("x", mx+11*dx/d);
      label.setAttribute("y", my+11*dy/d+3);
      label.textContent = String(i+1);
      labels.append(label);
    });
    figure.append(corners, labels);
    const notes = document.createElement("div");
    notes.className = "quiz-tip-figure-notes";
    const sideText = shapeFacts.sides ? shapeFacts.sides + " straight sides" : "One curved edge";
    for (const note of [sideText, shapeFacts.corners + " corners", shapeFacts.sides ? "Count each " + (question.prompt.includes("corners") ? "corner" : "side") + " once." : "The edge curves all the way around."]) {
      const line = document.createElement("div");
      addEnglishWordHints(line, note);
      notes.append(line);
    }
    row.append(figure, notes);
    if (!revision?.concept) tip.append(concept);
    tip.append(row);
    if (!revision?.concept && revisionShape === "triangle") addEnglishWordHints(explanation, question.type === "image-choice" ? "Look at the number of sides, not the size or direction of the shape." : "It is still a triangle even if we turn it around or change its size.");
  }
  const visual = quizTipVisual(revision?.visual);
  if (visual) tip.append(visual);
  if (revision?.example) workedExample(revision.example);
  tip.append(explanation);
  if (question.type === "written-answer" && question.exampleAnswer) {
    const example = document.createElement("div");
    addEnglishWordHints(example, "Example answer: " + question.exampleAnswer);
    tip.append(example);
  }
  const guides = {
    "multiple-choice": "Select all the correct answers, then press Next.",
    "sort": "Click or drag each option into the correct position.",
    "matching": "Click or drag each item to its matching answer, then press Check.",
    "typing": "Type your answer and press Enter to check.",
    "fill-blanks": "Fill in the blanks, then press Enter to check.",
    "written-answer": "Write your answer in your own words, then press Check."
  };
  if (guides[question.type]) {
    const questionPanel = document.createElement("div");
    questionPanel.className = "quiz-question-panel";
    const guide = document.createElement("div");
    guide.className = "quiz-question-guide";
    addEnglishWordHints(guide, guides[question.type]);
    questionPanel.append(prompt, guide);
    form.append(questionPanel, answers, tip);
  } else {
    form.append(prompt, answers, tip);
  }
  return form;
}

// Fit each tip diagram to its painted height while preserving its Normal-linked scale.
function fitQuizTipDiagrams(card) {
  for (const svg of card.querySelectorAll(".quiz-tip-figure svg")) {
    const {x, y, width, height} = svg.viewBox.baseVal;
    const style = getComputedStyle(svg);
    const pixelWidth = parseFloat(style.width);
    const pixelHeight = parseFloat(style.height);
    const fontSize = parseFloat(style.fontSize);
    const scale = Math.min(pixelWidth / width, pixelHeight / height);
    if (!(scale > 0 && fontSize > 0)) continue;
    const viewWidth = pixelWidth / scale;
    const viewX = x - (viewWidth - width) / 2;
    const fit = () => {
      if (!svg.isConnected) return;
      let top = Infinity;
      let bottom = -Infinity;
      for (const part of svg.querySelectorAll("path,rect,circle,ellipse,line,polyline,polygon,text")) {
        const box = part.getBBox();
        const paint = getComputedStyle(part);
        const stroke = paint.stroke === "none" ? 0 : (parseFloat(paint.strokeWidth) || 0) / 2;
        top = Math.min(top, box.y - stroke);
        bottom = Math.max(bottom, box.y + box.height + stroke);
      }
      const viewHeight = bottom - top;
      if (!Number.isFinite(viewHeight) || viewHeight <= 0) return;
      svg.setAttribute("viewBox", [viewX, top, viewWidth, viewHeight].join(" "));
      svg.style.setProperty("--quiz-tip-figure-height", (viewHeight * scale / fontSize) + "em");
    };
    fit();
    if (document.fonts && document.fonts.status === "loading") {
      document.fonts.ready.then(fit);
    }
  }
}

function renderPM3Question() {
  const session = activeQuiz;
  if (!session || session.kind !== "pm3-basics") return;
  hideEnglishTooltip();
  matchingCleanup?.();
  matchingCleanup = null;
  const question = session.questions[session.currentIndex];
  const card = quizContent;
  card.classList.add("math-basics-card");
  card.dataset.questionId = question.id;
  card.replaceChildren();
  const prompt = document.createElement("div");
  prompt.className = "math-basics-question-text";
  addEnglishWordHints(prompt, question.prompt);
   if (question.type === "image-question") {
    const row = document.createElement("div");
    row.className = "math-basics-visual-row";
    const picture = document.createElement("div");
    picture.className = "math-basics-picture";
    picture.append(pm3Shape(question.image));
    row.append(prompt, picture);
    card.append(createQuizQuestionForm(question, row, pm3ChoiceOptions(question, false)));
  } else if (question.type === "image-choice") {
    card.append(createQuizQuestionForm(question, prompt, pm3ChoiceOptions(question, true)));
  } else if (["choice", "multiple-choice", "true-false"].includes(question.type)) {
    card.append(createQuizQuestionForm(question, prompt, pm3ChoiceOptions(question, false)));
  } else if (question.type === "typing") {
    card.append(createQuizQuestionForm(question, prompt, pm3TypingAnswer(question)));
  } else if (question.type === "sort") {
    card.append(createQuizQuestionForm(question, prompt, pm3SortAnswer(question)));
  } else if (question.type === "matching") {
    card.append(createQuizQuestionForm(question, prompt, pm3MatchingAnswer(question)));
  } else if (question.type === "fill-blanks") {
    card.append(createQuizQuestionForm(question, prompt, pm3FillBlanksAnswer(question)));
  } else if (question.type === "written-answer") {
    card.append(createQuizQuestionForm(question, prompt, pm3WrittenAnswer()));
  } else {
    throw new Error("Unknown question style.");
  }
  fitQuizTipDiagrams(card);
  quizContent.scrollTop = 0;
  updateQuizProgress();
}

async function loadPM3MathBasics(topic) {
  resetQuizContent();
  const run = quizRenderRun;
  try {
    const response = await fetch("./id/math-pm3-basics.json", { cache: "no-store" });
    if (!response.ok) throw new Error("Questions could not load.");
    const bank = await response.json();
    if (!Array.isArray(bank) || bank.length < 10 ||
        bank.some(question => !question.explanation)) {
      throw new Error("Questions or explanations are missing.");
    }
    if (run !== quizRenderRun) return;
    const questions = selectPM3TopicQuestions(bank, topic);
    quizToolbarName.textContent = topic;
    const answers = questions.map(() => {
      const state = document.createElement("input");
      state.dataset.checked = "false";
      state.dataset.correct = "false";
      return state;
    });
    startQuiz(questions, answers);
    activeQuiz.kind = "pm3-basics";
    activeQuiz.quizName = topic;
    activeQuiz.currentIndex = 0;
    renderPM3Question();
  } catch (error) {
    if (run !== quizRenderRun) return;
    quizContent.textContent = topic + " could not load. Please try again.";
  }
}

// Multiple choice uses the existing Next/Finish slot: Check first, then advance.
function checkMultipleChoice(question) {
  if (!pm3CanAnswer()) return;
  const options = [...quizContent.querySelectorAll(".quiz-choice-answers button")];
  if (!options.some(button => button.getAttribute("aria-pressed") === "true")) return;
  const expected = new Set(question.answer.map(String));
  let correct = true;
  for (const button of options) {
    const chosen = button.getAttribute("aria-pressed") === "true";
    const required = expected.has(button.dataset.value);
    if (chosen !== required) correct = false;
    if (!chosen && !required) continue;
    const matched = chosen === required;
    button.classList.add(matched ? "is-right" : "is-wrong");
    const mark = button.parentElement.querySelector(".math-basics-mark");
    pm3SetMark(mark, matched);
    mark.innerHTML = matched ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    mark.setAttribute("aria-label", matched ? "Correct selection" : chosen ? "Incorrect selection" : "Missed correct answer");
  }
  pm3CommitAnswer(correct);
}

quizNextButton.addEventListener("click", () => {
  const session = activeQuiz;
  if (!session || session.kind !== "pm3-basics" ||
      session.completed || session.expired || quizSaving) return;
  if (session.answers[session.currentIndex].dataset.checked !== "true") {
    const question = session.questions[session.currentIndex];
    if (question.type === "multiple-choice") checkMultipleChoice(question);
    else if (question.type === "matching") quizContent.querySelector(".quiz-matching")?.checkAnswer();
    else if (question.type === "written-answer") quizContent.querySelector(".quiz-written-answer")?.checkAnswer();
    return;
  }
  if (session.currentIndex >= session.questions.length - 1) return;
  session.currentIndex += 1;
  renderPM3Question();
});
;(() => {
"use strict";
const mainPage=document.getElementById('main-page');
let windowLayer=100;
const raiseWindow=win=>{win.style.zIndex=String(++windowLayer);};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const popupIcon=(name,size='var(--design-icon-size)',className='')=>'<svg viewBox="0 0 24 24" class="'+className+'" style="width:'+size+';height:'+size+';flex:none" fill="none" stroke="var(--design-icon)" stroke-width="var(--design-icon-stroke)" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+({pin:'<path d="M9 3h6l-1 3v5l4 4H6l4-4V6L9 3ZM12 15v7"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',right:'<path d="m9 6 6 6-6 6"/>',up:'<path d="m6 15 6-6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>'}[name]||'')+'</svg>';
const popupAction=(name,label,attrs='',type='button')=>'<button type="'+type+'" '+attrs+' data-popup-icon="'+name+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" style="--button-bg:transparent;--action-padding:var(--compact-gap);--button-radius:var(--small-radius)">'+popupIcon(name)+'</button>';
const triangle=dir=>popupIcon(dir);
const arrows='<div class="scroll-buttons">'+[-1,1].map(n=>'<button type="button" data-scroll="'+n+'" aria-label="'+(n<0?'Scroll up':'Scroll down')+'">'+triangle(n<0?'up':'down')+'</button>').join('')+'</div>';
function canStartPreviewDrag(win,e){
 if(e.button!==0)return false;
 const target=e.target,header=win.querySelector(':scope > .wallet-form > .wallet-row:first-child');
 if(target.closest('button,input,select,textarea,a,label,summary,canvas,[contenteditable]'))return false;
 if(header&&header.contains(target))return true;
 if(target.closest('.entry-row'))return false;
 if(target===win){
  const r=win.getBoundingClientRect();
  return e.clientX>=r.left+win.clientLeft&&e.clientX<r.left+win.clientLeft+win.clientWidth&&e.clientY>=r.top+win.clientTop&&e.clientY<r.top+win.clientTop+win.clientHeight;
 }
 return target.matches('.wallet-form,.wallet-actions');
}
function installPopupDrag(win,move){
 let drag=null;
 const stop=()=>{drag=null;};
 win.addEventListener('pointerdown',e=>{
  raiseWindow(win);if(!canStartPreviewDrag(win,e))return;
  const r=win.getBoundingClientRect();
  drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
  try{win.setPointerCapture(e.pointerId);}catch{}e.preventDefault();
 });
 win.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  move(e.clientX-drag.x,e.clientY-drag.y);
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture','close'])win.addEventListener(event,stop);
 return stop;
}
const sharedTextSelector='#quiz-toolbar-actions button,#quiz-list .entry-row:not([data-category-toggle]),#score-dialog button:not([data-popup-icon],.wallet-arrow)';
let wordFocus=null,wordHover=null,wordKeyboard=null;
function setWordTarget(previous,next,attr){if(previous!==next){previous?.removeAttribute(attr);next?.setAttribute(attr,'');}return next;}
function prepareSharedText(root){
 const nodes=new Set(root.querySelectorAll?root.querySelectorAll(sharedTextSelector):[]);
 if(root.nodeType===1){const owner=root.closest(sharedTextSelector);if(owner)nodes.add(owner);}
 for(const button of nodes){
  const walker=document.createTreeWalker(button,NodeFilter.SHOW_TEXT),texts=[];
  for(let node=walker.nextNode();node;node=walker.nextNode()){
   const parent=node.parentElement;
   if(!node.textContent.trim()||!parent||parent.closest('svg,script,style,[aria-hidden="true"],input,textarea,select'))continue;
   if(parent.closest('.shared-focus-text'))continue;
   texts.push(node);
  }
  for(const node of texts){
   const parent=node.parentElement;if(!parent)continue;
   if(parent.matches('.marker,.cell-text')&&parent.childNodes.length===1){parent.classList.add('shared-focus-text');continue;}
   const label=document.createElement('span');label.className='shared-focus-text';label.textContent=node.textContent;node.replaceWith(label);
  }
  for(const label of button.querySelectorAll('.shared-focus-text:not(.nav-icon)')){
   if(button.matches('[data-form-tab]'))label.classList.toggle('marker',!button.hasAttribute('data-score-subject')||button.getAttribute('aria-pressed')==='true');
   if(label.querySelector(':scope > .shared-label-text'))continue;
   if(label.childNodes.length!==1||!(label.firstChild.nodeType===Node.TEXT_NODE||label.firstElementChild?.matches('s')))continue;
   const text=document.createElement('span');text.className='shared-label-text';text.append(label.firstChild);label.append(text);
  }
  if(button.querySelector('.shared-focus-text'))button.setAttribute('data-shared-text','');
  const directLabels=[...button.querySelectorAll(':scope > .shared-focus-text:not(.nav-icon)')];
  const restPill=directLabels.length===1&&!button.matches('.entry-row,[data-form-tab]');
  button.toggleAttribute('data-rest-text-pill',restPill);
 }
}

const sharedTextObserver=new MutationObserver(records=>{const roots=new Set();for(const record of records){if(record.target.nodeType===1)roots.add(record.target);for(const node of record.addedNodes)if(node.nodeType===1)roots.add(node);}for(const root of roots)prepareSharedText(root);});
sharedTextObserver.observe(mainPage,{childList:true,subtree:true});
const quizListPanel=document.getElementById("quiz-list");
quizListPanel.insertAdjacentHTML("beforeend",arrows);
quizListPanel.addEventListener("click",e=>{const button=e.target.closest(".scroll-buttons button[data-scroll]");if(button)document.getElementById("quiz-levels").scrollBy({top:Number(button.dataset.scroll)*180,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});});
function wordTarget(target){let label=target.closest?.('.shared-focus-text');const button=target.closest?.(sharedTextSelector);if(!label&&button){const labels=[...button.querySelectorAll('.shared-focus-text')].filter(el=>el.getClientRects().length);if(labels.length===1)label=labels[0];}return label&&label.closest(sharedTextSelector)&&!label.closest('button:disabled,[data-saving-fill]')?label:null;}
document.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')wordHover=setWordTarget(wordHover,e.target.closest('.shared-focus-text')?wordTarget(e.target):null,'data-word-hover');});
document.addEventListener('pointerout',e=>{if(wordHover&&(!e.relatedTarget||!wordHover.contains(e.relatedTarget)))wordHover=setWordTarget(wordHover,null,'data-word-hover');});
document.addEventListener('click',e=>{wordFocus=setWordTarget(wordFocus,wordTarget(e.target),'data-word-focus');wordKeyboard=setWordTarget(wordKeyboard,null,'data-word-keyboard');},true);
document.addEventListener('focusin',e=>{const b=e.target.closest?.(sharedTextSelector);if(b?.matches(':focus-visible'))wordKeyboard=setWordTarget(wordKeyboard,[...b.querySelectorAll('.shared-focus-text')].find(el=>el.getClientRects().length)||null,'data-word-keyboard');});
document.addEventListener('focusout',()=>{wordKeyboard=setWordTarget(wordKeyboard,null,'data-word-keyboard');});

function scoreDate(date){return date.replace(/^(\d{4})-0?(\d{1,2})-0?(\d{1,2})$/, '$1-$2-$3');}
const scoreButton=document.getElementById('score-button');
let scoreWindow=null,scoreSubject=null,scoreOwner=null;
const scoreFolds=new Map();
function setScorePin(win,pinned){
 win.dataset.pinned=String(pinned);
 const pin=win.querySelector('[data-score-pin]');
 pin.setAttribute('aria-pressed',String(pinned));
 pin.setAttribute('aria-label',pinned?'Unpin window':'Pin window');
 pin.title=pinned?'Unpin window':'Pin window';
 pin.classList.toggle('selected',pinned);
 const close=win.querySelector('[data-close]');if(close)close.hidden=!pinned;
}
function renderScoreWindow(){
 const win=scoreWindow;
 if(!win?.open)return;
 if(!signedInUserId||signedInUserId!==scoreOwner||homeScoresCacheUserId!==scoreOwner){win.close();return;}
 const records=subjectScoreRecords(),names=scoreSubjects(records);
 if(!names.includes(scoreSubject))scoreSubject=names.includes(navigationSubject)?navigationSubject:names[0]||null;
 const tabs=win.querySelector('[data-score-tabs]'),body=win.querySelector('[data-popup-scroll-body]');
 const top=body.scrollTop;
 tabs.innerHTML=names.map(subject=>{
  const active=subject===scoreSubject;
  return '<button type="button" data-form-tab="'+esc(subject)+'" data-score-subject="'+esc(subject)+'" data-subject-group="'+subjectGroup(subject)+'" class="'+(active?'selected':'')+'" aria-pressed="'+active+'"><span class="shared-focus-text'+(active?' marker':'')+'"><span class="shared-label-text">'+esc(subject)+'</span></span></button>';
 }).join('');
 const groups=groupedScoreRecords(scoreSubject,records);
 body.dataset.subjectGroup=String(subjectGroup(scoreSubject));
 body.innerHTML=groups.length?groups.map(([level,rows])=>{
  const key=JSON.stringify([scoreSubject,level]),open=scoreFolds.get(key)??true;
  return '<section class="record-date-group"><button class="entry-row" type="button" data-category-toggle="'+esc(level)+'" data-score-level="'+esc(level)+'" aria-expanded="'+open+'"><strong>'+esc(level)+'</strong><span aria-hidden="true">'+popupIcon('right')+'</span></button><div role="table" aria-label="'+esc(level+' scores')+'" data-category-rows'+(open?'':' hidden')+'>'+rows.map(record=>{
   const date=scoreDate(String(record.date||'').slice(0,10))||'-',percent=Math.round(100*record.score/record.total)+'%';
   return '<div class="score-record" role="row"><span role="cell"><span class="cell-text" title="'+esc(record.quiz)+'">'+esc(record.quiz)+'</span></span><span role="cell" title="'+esc(date)+'">'+esc(date)+'</span><span role="cell">'+esc(percent)+'</span></div>';
  }).join('')+'</div></section>';
 }).join(''):'<p>-</p>';
 body.scrollTop=top;
 prepareSharedText(win);
}
function positionScoreWindow(win,left,top){
 const bounds=frame.getBoundingClientRect();
 const scale=bounds.width/frame.offsetWidth||1;
 Object.assign(win.style,{margin:'0',right:'auto',bottom:'auto',left:Math.max(0,Math.min((left-bounds.left)/scale,frame.clientWidth-win.offsetWidth))+'px',top:Math.max(0,Math.min((top-bounds.top)/scale,frame.clientHeight-win.offsetHeight))+'px'});
}
function openScoreWindow(){
 if(!signedInUserId||homeScoresCacheUserId!==signedInUserId)return;
 if(scoreWindow?.open){raiseWindow(scoreWindow);return;}
 scoreOwner=signedInUserId;scoreSubject=navigationSubject;scoreFolds.clear();
 const win=document.createElement('dialog');win.id='score-dialog';win.className='wallet-dialog';win.setAttribute('aria-label','Score');
 win.innerHTML='<div class="wallet-form"><div class="wallet-row"><h2>Score</h2><div class="wallet-actions">'+popupAction('pin','Pin window','data-score-pin aria-pressed="false"')+popupAction('close','Close','data-close hidden')+'</div></div><div class="wallet-actions score-tabs" data-score-tabs aria-label="Subjects"></div><div class="wallet-scroll" data-popup-scroll-body></div>'+arrows+'</div>';
 mainPage.append(win);scoreWindow=win;
 win.addEventListener('close',()=>{if(scoreWindow===win){scoreWindow=null;scoreOwner=null;scoreButton.setAttribute('aria-expanded','false');}win.remove();},{once:true});
 win.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-close')){win.close();return;}
  if(b.dataset.scroll!==undefined){win.querySelector('[data-popup-scroll-body]').scrollBy({top:Number(b.dataset.scroll)*180,behavior:'smooth'});return;}
  if(b.hasAttribute('data-score-pin')){setScorePin(win,win.dataset.pinned!=='true');return;}
  if(b.hasAttribute('data-score-subject')){scoreSubject=b.dataset.scoreSubject;win.querySelector('[data-popup-scroll-body]').scrollTop=0;renderScoreWindow();return;}
  if(b.hasAttribute('data-score-level')){
   const open=b.getAttribute('aria-expanded')!=='true';
   scoreFolds.set(JSON.stringify([scoreSubject,b.dataset.scoreLevel]),open);b.setAttribute('aria-expanded',String(open));b.nextElementSibling.hidden=!open;
  }
 });
 win.show();raiseWindow(win);setScorePin(win,false);installPopupDrag(win,(left,top)=>positionScoreWindow(win,left,top));
 scoreButton.setAttribute('aria-expanded','true');
 renderScoreWindow();
}
scoreButton.addEventListener('click',openScoreWindow);
document.addEventListener('click',e=>{
 if(scoreWindow?.open&&scoreWindow.dataset.pinned!=='true'&&!scoreWindow.contains(e.target)&&!scoreButton.contains(e.target))scoreWindow.close();
},true);
document.addEventListener('quiz-scores-updated',renderScoreWindow);
document.getElementById('logout').addEventListener('click',()=>scoreWindow?.close());

})();