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
// Identity is independent of the name shown in the quiz list and score list.
const EQUATION_BANKS = Object.freeze({
  add: {id:"math.equation.add",name:"Add",legacyNames:["Add"],file:"math-add.json",symbol:"+",title:"Addition",result:(a,b)=>a+b},
  subtract: {id:"math.equation.subtract",name:"Subtract",legacyNames:["Subtract"],file:"math-subtract.json",symbol:"−",title:"Subtraction",result:(a,b)=>a-b},
  multiply: {id:"math.equation.multiply",name:"Multiply",legacyNames:["Times Tables","Multiply"],file:"math-times-tables.json",symbol:"×",title:"Multiplication",result:(a,b)=>a*b},
  divide: {id:"math.equation.divide",name:"Divide",legacyNames:["Divide"],file:"math-divide.json",symbol:"÷",title:"Division",result:(a,b)=>a/b}
});
const PRIMARY3_BANKS = Object.freeze({
  Math: [
    {id:"math.primary3.numbers",name:"Numbers",topic:"Numbers",legacyNames:["Numbers"],file:"math-pm3.json"},
    {id:"math.primary3.operations",name:"Operations",topic:"Operations",legacyNames:["Operations"],file:"math-pm3.json"},
    {id:"math.primary3.fractions",name:"Fractions",topic:"Fractions",legacyNames:["Fractions"],file:"math-pm3.json"},
    {id:"math.primary3.money",name:"Money",topic:"Money",legacyNames:["Money"],file:"math-pm3.json"},
    {id:"math.primary3.time",name:"Time",topic:"Time",legacyNames:["Time"],file:"math-pm3.json"},
    {id:"math.primary3.measurement",name:"Measurement",topic:"Measurement",legacyNames:["Measurement"],file:"math-pm3.json"},
    {id:"math.primary3.shapes",name:"Shapes",topic:"Shapes",legacyNames:["Shapes"],file:"math-pm3.json"},
    {id:"math.primary3.coordinates",name:"Coordinates",topic:"Coordinates",legacyNames:["Coordinates"],file:"math-pm3.json"},
    {id:"math.primary3.data",name:"Data",topic:"Data",legacyNames:["Data"],file:"math-pm3.json"}
  ],
  English: [
    {id:"english.primary3.vocabulary",name:"Vocabulary",topic:"Vocabulary",legacyNames:["Vocabulary"],file:"english-pm3.json"}
  ]
});
const quizCatalog = [
  ...Object.entries(EQUATION_BANKS).map(([key,entry])=>({id:entry.id,level:"Equation",subject:"Math",name:entry.name,legacyNames:entry.legacyNames,open:button=>loadMathQuiz(key,button)})),
  ...Object.entries(PRIMARY3_BANKS).flatMap(([subject,entries])=>entries.map(entry=>{
    const quiz={...entry,level:"Primary 3",subject};
    return {...quiz,open:button=>loadPrimary3Quiz(quiz,button)};
  }))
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
function linkedScoreQuiz(record) {
  const candidates=quizCatalog.filter(q=>q.subject===record.subject);
  if(typeof record.quizId==="string"&&record.quizId)
    return candidates.find(q=>q.id===record.quizId)||null;
  // One-time compatibility bridge for historical records that have no stable quiz ID.
  const matches=candidates.filter(q=>q.legacyNames.includes(record.quiz));
  return matches.length===1?matches[0]:null;
}
function scoreQuizTitle(record) {
  return linkedScoreQuiz(record)?.name||record.quiz;
}
function scoreLevel(record) {
  const linked=linkedScoreQuiz(record);
  if (linked?.id==="math.equation.multiply" && (typeof record.level!=="string" || !record.level.trim() || record.level.trim()==="Basic")) return "Equation";
  if(typeof record.level==="string" && record.level.trim()) return record.level.trim();
  if (record.subject==="Math" && record.quiz==="Basic Knowledge") return "Primary 3";
  return linked?.level||"Other";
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
    title.className = 'font-secondary-underline';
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
        quiz.open(button);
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
const quizTimeWarning = document.getElementById("quiz-time-warning");
const quizExitButton = document.getElementById("quiz-exit");
const quizNextButton = document.getElementById("quiz-next");
const quizToolbarName = document.getElementById("quiz-toolbar-name");
const quizToolbarMiddle = document.getElementById("quiz-toolbar-middle");
const quizToolbarActions = document.getElementById("quiz-toolbar-actions");
const quizFinishButton = document.getElementById("quiz-finish");
let quizRenderRun = 0;
let quizLoadState = null;

// Reuse the selected label's highlighter; advance only on completed work.
function clearQuizLoadProgress(state = quizLoadState) {
  if (!state || state !== quizLoadState) return;
  clearTimeout(state.finishTimer);
  state.button.removeAttribute("data-quiz-loading");
  state.button.removeAttribute("aria-busy");
  state.button.style.removeProperty("--quiz-load-progress");
  quizLoadState = null;
}

function beginQuizLoadProgress(button, run) {
  if (!button) return null;
  const state = { button, run, progress: 0, finishTimer: null };
  quizLoadState = state;
  button.setAttribute("data-quiz-loading", "");
  button.setAttribute("aria-busy", "true");
  updateQuizLoadProgress(state, 5);
  return state;
}

function updateQuizLoadProgress(state, progress) {
  if (!state || state !== quizLoadState || state.run !== quizRenderRun) return;
  state.progress = Math.max(state.progress, Math.min(100, progress));
  state.button.style.setProperty("--quiz-load-progress", state.progress + "%");
}

function finishQuizLoadProgress(state, ready) {
  if (!state || state !== quizLoadState) return;
  if (!ready || state.run !== quizRenderRun) {
    clearQuizLoadProgress(state);
    return;
  }
  updateQuizLoadProgress(state, 100);
  // Retain the completed paint just long enough for the existing .18s transition.
  // The quiz is already available; this does not delay its rendering or clock.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    clearQuizLoadProgress(state);
  } else {
    state.finishTimer = setTimeout(() => clearQuizLoadProgress(state), 180);
  }
}

let activeQuiz = null;
const QUIZ_SETTINGS = Object.freeze({warningMinutes:5,pauseDuringTip:true});
const PM3_SETTINGS = Object.freeze({questionsPerAttempt:15,answerTimeMinutes:15});
const EQUATION_SETTINGS = Object.freeze({questionsPerAttempt:10,answerTimeMinutes:30,bankSize:300,masteryVersion:1,foundationPassCount:5,laterPassCount:3});
let quizTimerId = null;
let quizDeadline = 0;
let quizSaving = false;
let matchingCleanup = null;
let equationScrollCleanup = null;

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
  equationScrollCleanup?.();
  equationScrollCleanup = null;
  clearQuizLoadProgress();
  clearScoreExitProgress(activeQuiz);
  matchingCleanup?.();
  matchingCleanup = null;
  stopQuizTimer();
  setStageNavigationDisabled(false);
  quizRenderRun += 1;
  activeQuiz = null;
  quizSaving = false;
  quizToolbar.hidden = true;
  if (quizTimeWarning) quizTimeWarning.hidden = true;
  quizToolbarMiddle.style.removeProperty("display");
  quizToolbarActions.style.removeProperty("display");
  quizFinishButton.hidden = true;
  quizNextButton.hidden = true;
  quizNextButton.disabled = true;
  quizFinishButton.disabled = false;
  quizFinishButton.textContent = "Finish";
  quizExitButton.disabled = false;
  quizExitButton.hidden = false;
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
  const session = activeQuiz;
  if (!session) return;
  const checked = session.answers.filter(answer => answer.dataset.checked === "true").length;
  const total = session.answers.length;
  const attempted = session.answers.filter(answer => answer.dataset.checked === "true" || answer.dataset.draft !== undefined).length;
  quizCount.querySelector("strong").textContent = attempted;
  quizCount.querySelector("[data-count-total]").textContent = " / " + total;
  const finished = checked === total;
  const reviewing = session.kind === "pm3-basics" && session.answers[session.currentIndex]?.dataset.checked === "true";
  quizNextButton.hidden = !reviewing || finished || session.completed || session.expired || quizSaving;
  quizNextButton.disabled = quizNextButton.hidden;
  const showFinish = session.finalScore
    ? !!session.scoreSaveFailed || (session.expired && quizSaving)
    : !session.expired && finished;
  quizFinishButton.hidden = !showFinish;
  quizFinishButton.disabled = !showFinish || quizSaving;
  quizExitButton.hidden = finished || session.completed || session.expired || !!session.finalScore;
  quizExitButton.disabled = quizExitButton.hidden || quizSaving;
  const submit = session.kind === "pm3-basics" && quizContent.querySelector(".quiz-question-submit");
  if (submit) {
    const type = session.questions[session.currentIndex].type;
    const ready = type === "multiple-choice"
      ? !!quizContent.querySelector(".quiz-choice-answers button[aria-pressed='true']")
      : !!quizContent.querySelector(".quiz-written-answer textarea")?.value.trim();
    submit.hidden = reviewing || session.completed || session.expired || quizSaving;
    submit.disabled = submit.hidden || !ready;
  }
}

function rememberQuizDraft(answer, correct) {
  if (correct === undefined) delete answer.dataset.draft;
  else answer.dataset.draft = correct === null ? "ungraded" : String(correct);
  updateQuizProgress();
}
function rememberPM3Draft(correct) {
  if (!pm3CanAnswer()) return;
  rememberQuizDraft(activeQuiz.answers[activeQuiz.currentIndex],correct);
}
function submitTimedOutDrafts(session) {
  session.answers.forEach((answer,index) => {
    if (answer.dataset.checked === "true" || answer.dataset.draft === undefined) return;
    if (session.kind === "pm3-basics" &&
        ["sort", "matching", "multiple-choice", "written-answer"].includes(session.questions[index]?.type)) return;
    const draft = answer.dataset.draft;
    answer.dataset.checked = "true";
    answer.dataset.correct = draft;
    if (session.history) {
      pm3RecordSubmittedAnswer(session,session.questions[index],draft === "ungraded" ? null : draft === "true");
    }
  });
}
function quizMonotonicNow() {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}
function quizRemaining(session) {
  if (session.clockPaused) return session.remainingMs;
  const monotonic = Number.isFinite(session.monotonicDeadline) ? session.monotonicDeadline - quizMonotonicNow() : Infinity;
  return Math.max(0,Math.min(session.remainingMs,quizDeadline-Date.now(),monotonic));
}
function updateQuizClock() {
  if (!activeQuiz || activeQuiz.completed || activeQuiz.expired || activeQuiz.finalScore) return;
  const session = activeQuiz;
  session.remainingMs = quizRemaining(session);
  const remaining = Math.max(0, Math.ceil(session.remainingMs / 1000));
  const minutes = Math.floor(remaining / 60), seconds = remaining % 60;
  quizClock.querySelector("strong").textContent = minutes;
  quizClock.querySelector("[data-time-rest]").textContent =
    " min " + seconds + " sec";

  if (quizTimeWarning) quizTimeWarning.hidden = !(remaining > 0 && remaining <= QUIZ_SETTINGS.warningMinutes * 60);
  if (remaining === 0) {
    stopQuizTimer();
    session.expired = true;
    session.remainingMs = 0;
    submitTimedOutDrafts(session);
    session.answers.forEach(answer => { answer.disabled = true; });
    quizContent.querySelectorAll("button, input, textarea").forEach(control => { control.disabled = true; });
    quizNextButton.hidden = true;
    updateQuizProgress();
    void finishQuiz();
  }
}

function pauseQuizClock() {
  const session=activeQuiz;
  if(!session||!QUIZ_SETTINGS.pauseDuringTip||session.clockPaused||session.expired||session.completed)return;
  session.remainingMs=quizRemaining(session);
  session.clockPaused=true;
  stopQuizTimer();
  updateQuizClock();
}
function resumeQuizClock() {
  const session=activeQuiz;
  if(!session||!session.clockPaused||session.expired||session.completed)return;
  quizDeadline=Date.now()+session.remainingMs;
  session.monotonicDeadline=quizMonotonicNow()+session.remainingMs;
  session.clockPaused=false;
  updateQuizClock();
  if(!session.expired)quizTimerId=setInterval(updateQuizClock,1000);
}
function startQuiz(questions, answers, kind, entry) {
  if (activeQuiz && !activeQuiz.completed) return;
  if(!entry?.id || !entry.subject || !entry.level || !entry.name)throw new Error("Quiz identity is missing.");
  stopQuizTimer();
  setStageNavigationDisabled(true);
  activeQuiz = {
    questions,
    answers,
    startedAt: new Date().toISOString(),
    kind,
    subject:entry.subject,
    quizName:entry.name,
    quizId:entry.id,
    level:entry.level,
    currentIndex:kind==="pm3-basics"?0:undefined,
    clockPaused:false,
    remainingMs:(kind==="pm3-basics"?PM3_SETTINGS.answerTimeMinutes:EQUATION_SETTINGS.answerTimeMinutes)*60*1000,
    completed: false,
    expired: false
  };
  quizToolbar.dataset.subjectGroup = String(subjectGroup(entry.subject));
  quizToolbar.hidden = false;
  if (quizTimeWarning) quizTimeWarning.hidden = true;
  quizToolbarMiddle.style.removeProperty("display");
  quizToolbarActions.style.removeProperty("display");
  quizExitButton.disabled = false;
  quizExitButton.hidden = false;
  quizFinishButton.disabled = false;
  quizFinishButton.textContent = "Finish";
  quizFinishButton.hidden = true;
  quizDeadline = Date.now() + activeQuiz.remainingMs;
  activeQuiz.monotonicDeadline = quizMonotonicNow() + activeQuiz.remainingMs;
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
    name: score.subject + " " + score.quiz + " " + score.completedAt.replace(/[:.]/g, "-") + ".json",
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

// Use the shared highlighter fill, with real save milestones and no simulated success.
function clearScoreExitProgress(session) {
  const state = session?.scoreExitProgress;
  if (!state) return;
  clearInterval(state.timer);
  clearTimeout(state.finishTimer);
  state.button.removeAttribute("data-saving-fill");
  state.button.removeAttribute("aria-busy");
  state.button.style.removeProperty("--quiz-save-progress");
  session.scoreExitProgress = null;
}

function advanceScoreExitProgress(session, value) {
  const state = session.scoreExitProgress;
  if (!state || activeQuiz !== session) return;
  state.progress = Math.max(state.progress, value);
  state.limit = value >= 100 ? 100 : value >= 55 ? 94 : value >= 25 ? 54 : 24;
  state.button.style.setProperty("--quiz-save-progress", state.progress.toFixed(2) + "%");
}

function beginScoreExitProgress(session) {
  if (!session.scoreExitButton) return;
  clearScoreExitProgress(session);
  const button = session.scoreExitButton;
  button.disabled = true;
  button.setAttribute("data-saving-fill", "");
  button.setAttribute("aria-busy", "true");
  const state = {button, progress:0, limit:24, timer:null, finishTimer:null};
  session.scoreExitProgress = state;
  advanceScoreExitProgress(session, 5);
  state.timer = setInterval(() => {
    if (activeQuiz !== session || session.scoreExitProgress !== state) {
      clearInterval(state.timer);
      return;
    }
    state.progress = Math.min(state.limit, state.progress + Math.max(.12, (state.limit - state.progress) * .09));
    button.style.setProperty("--quiz-save-progress", state.progress.toFixed(2) + "%");
  }, 100);
}

function finishScoreExitProgress(session) {
  const state = session.scoreExitProgress;
  if (!state || activeQuiz !== session) return;
  clearInterval(state.timer);
  advanceScoreExitProgress(session, 100);
  state.button.removeAttribute("aria-busy");
  state.button.disabled = false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    clearScoreExitProgress(session);
  } else {
    state.finishTimer = setTimeout(() => clearScoreExitProgress(session), 180);
  }
}

function showQuizScore(score, session) {
  equationScrollCleanup?.();
  equationScrollCleanup = null;
  const result = document.createElement("div");
  result.className = "math-quiz-score";

  const label = document.createElement("span");
  label.className = "math-quiz-score-heading marker";
  label.dataset.subjectGroup = String(subjectGroup(score.subject || navigationSubject));
  label.textContent = score.timedOut ? "Timed out" : "Quiz complete";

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
  // Timed-out attempts retain the existing automatic exit after confirmed save.
  if (!score.timedOut) {
    const actions = document.createElement("nav");
    actions.className = "wallet-nav";
    actions.dataset.subjectGroup = label.dataset.subjectGroup;
    actions.setAttribute("aria-label", "Score actions");
    const exit = document.createElement("button");
    exit.type = "button";
    exit.disabled = true;
    exit.setAttribute("data-shared-text", "");
    exit.setAttribute("data-rest-text-pill", "");
    const highlight = document.createElement("span");
    highlight.className = "shared-focus-text";
    const text = document.createElement("span");
    text.className = "shared-label-text";
    text.textContent = "Exit";
    highlight.append(text);
    exit.append(highlight);
    exit.addEventListener("click", () => {
      if (activeQuiz === session && session.completed && !quizSaving) showQuizList();
    });
    actions.append(exit);
    result.append(actions);
    session.scoreExitButton = exit;
  }
  quizContent.classList.remove("math-basics-card");
  quizContent.removeAttribute("data-question-id");
  quizContent.replaceChildren(result);
  quizContent.scrollTop = 0;
}

async function finishQuiz() {
  const session = activeQuiz;
  if (!session || session.completed || quizSaving ||
      (!session.expired && session.answers.some(answer => answer.dataset.checked !== "true"))) return;
  if (!session.finalScore && !session.expired && !session.clockPaused && quizRemaining(session) <= 0) {
    updateQuizClock();
    return;
  }
  const owner = signedInUserId;
  if (!owner) return;

  quizSaving = true;
  session.scoreSaveFailed = false;
  quizNextButton.hidden = true;
  stopQuizTimer();
  if (quizTimeWarning) quizTimeWarning.hidden = true;
  quizFinishButton.hidden = !session.expired;
  quizFinishButton.disabled = true;
  quizExitButton.hidden = true;
  quizExitButton.disabled = true;
  quizFinishButton.textContent = "Finish";
  quizFinishButton.title = "";

  if (!session.finalScore) {
    session.finalScore = {
      subject: session.subject,
      quiz: session.quizName,
      quizId:session.quizId,
      level: session.level,
      score: session.answers.filter(answer => answer.dataset.correct === "true").length,
      total: session.answers.filter((answer,index) => answer.dataset.correct !== "ungraded" &&
        session.questions[index].type !== "written-answer").length,
      ...(session.expired ? {timedOut:true} : {}),
      questionIds: session.questions.map(question => question.id),
      startedAt: session.startedAt,
      completedAt: new Date().toISOString()
    };
    session.answers.forEach(answer => { answer.readOnly = true; });
    showQuizScore(session.finalScore, session);
  }

  beginScoreExitProgress(session);
  try {
    if(session.history) await pm3FlushHistory(session.owner,true);
    advanceScoreExitProgress(session, 25);
    const token = await freshScoreToken();
    if (signedInUserId !== owner) return;
    advanceScoreExitProgress(session, 55);
    await saveCompletedScore(token, session.finalScore);
    if (signedInUserId !== owner) return;
    // A confirmed score belongs to the signed-in account, not the open quiz screen.
    homeScoresVersion += 1;
    const needsHistory = homeScoresCacheUserId !== owner || !Array.isArray(homeScoresCache);
    if (needsHistory) {
      homeScoresCache = [];
      homeScoresCacheUserId = owner;
    }
    if (!homeScoresCache.some(record => record.attemptId === session.finalScore.attemptId)) {
      homeScoresCache.push({
        attemptId: session.finalScore.attemptId,
        subject: session.finalScore.subject,
        quiz: session.finalScore.quiz,
        ...(session.finalScore.quizId?{quizId:session.finalScore.quizId}:{}),
        level: session.finalScore.level,
        score: session.finalScore.score,
        total: session.finalScore.total,
        ...(session.finalScore.timedOut ? {timedOut:true} : {}),
        date: session.finalScore.completedAt
      });
    }
    renderSubjectSummary();
    if (needsHistory) {
      // Recover earlier records without dropping the just-confirmed score.
      getHomeScores(token).then(scores => {
        if (signedInUserId !== owner || accessToken !== token ||
            homeScoresCacheUserId !== owner || !Array.isArray(homeScoresCache)) return;
        const merged = new Map(scores.map(record => [record.attemptId, record]));
        homeScoresCache.forEach(record => merged.set(record.attemptId, record));
        homeScoresCache = [...merged.values()];
        renderSubjectSummary();
      }).catch(() => {});
    }
    if (activeQuiz !== session) return;
    session.completed = true;
    if (session.expired) {
      showQuizList();
      return;
    }
    setStageNavigationDisabled(false);
    quizFinishButton.hidden = true;
    quizFinishButton.disabled = true;
    quizExitButton.hidden = true;
    quizExitButton.disabled = true;
    finishScoreExitProgress(session);
  } catch (error) {
    if (activeQuiz !== session) return;
    session.scoreSaveFailed = true;
    quizFinishButton.textContent = "Reconnect";
    quizFinishButton.hidden = false;
    quizFinishButton.disabled = false;
    quizFinishButton.title = "Could not save to Google Drive. Please try again.";
  } finally {
    if (!session.completed) clearScoreExitProgress(session);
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
    const valueText = document.createElement("span");
    valueText.textContent = totals ? Math.round(100 * totals.score / totals.total) + "%" : "-";
    value.append(valueText);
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
      return {attemptId:file.id,subject:score.subject,quiz:score.quiz,...(typeof score.quizId==="string"?{quizId:score.quizId}:{}),level:scoreLevel(score),score:score.score,total:score.total,
        ...(score.timedOut===true ? {timedOut:true} : {}),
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

quizExitButton.addEventListener("click", showQuizList);
quizFinishButton.addEventListener("click", () => void finishQuiz());

function openQuizMenu() {
  selectedQuizEntry = null;
  resetQuizContent();
  renderQuizList();
}

function showQuizList() {
  selectedQuizEntry = null;
  resetQuizContent();
  quizLevels.querySelectorAll("[aria-pressed]").forEach(row => row.setAttribute("aria-pressed", "false"));
}

/* Reusable English word explanations; add Malay/Korean entries here later. */
const englishWordMeanings = new Map([["sen", "cent"]]);

function quizInlineSymbol(value) {
  const symbol = document.createElement("span");
  symbol.className = value === "→" ? "quiz-inline-symbol quiz-inline-arrow" : /^_{3,}$/.test(value) ? "quiz-inline-symbol quiz-inline-blank" : "quiz-math-symbol";
  symbol.textContent = value;
  return symbol;
}
function addEnglishWordHints(element, text) {
  const phrase = String(text);
  const words = [...englishWordMeanings.keys()]
    .sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    "((?<![\\p{L}\\p{N}])(?:" + words.join("|") + ")(?![\\p{L}\\p{N}])|→|_{3,}|[+−×÷=<>≤≥≠])", "giu"
  );
  element.replaceChildren(...phrase.split(pattern).map(part => {
    if (/^[→+−×÷=<>≤≥≠]$/.test(part) || /^_{3,}$/.test(part)) return quizInlineSymbol(part);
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
  for (const key of ["--teal","--normal","--design-font","--design-regular-weight","--design-marker-bleed","--design-marker-height","--design-hover","--design-green-marker"]) {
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
quizContent.addEventListener("scroll", hideEnglishTooltip, true);
quizContent.addEventListener("focusin", event => {
  const word = event.target.closest?.(".foreign-word");
  if (!word) return;
  const rect = word.getBoundingClientRect();
  showEnglishTooltip(word, rect.right, rect.top);
});
quizContent.addEventListener("focusout", hideEnglishTooltip);

// This is a tipsheet presentation check, never an answer-grading rule.
function quizTipIsAnswerOnly(question, example) {
  const types = ["choice", "multiple-choice", "true-false", "image-question", "image-choice", "typing", "fill-blanks", "sort", "matching"];
  if (!types.includes(question.type) || typeof example !== "string" || !example.trim() || question.answer == null) return false;
  const normalize = value => {
    const text = String(value).normalize("NFC").trim().replace(/\s+/g, " ");
    const numeric = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text) ? text.replace(/,/g, "") : text;
    return question.answerComparison?.caseSensitive === false || question.type === "true-false"
      ? numeric.toLocaleLowerCase("en-GB") : numeric;
  };
  const groups = (Array.isArray(question.answer) ? question.answer : [question.answer])
    .map(answer => (Array.isArray(answer) ? answer : [answer]).map(normalize));
  const text = normalize(example);
  if (groups.length === 1) return groups[0].includes(text);
  // Only a literal list of the answers is redundant. Keep equations, comparison
  // sequences, arrows, explanatory sentences, worked examples and diagrams.
  const parts = example.trim().split(/,\s+|;\s+|\s+and\s+|\n+/).map(normalize);
  if (parts.length !== groups.length) return false;
  if (question.type !== "multiple-choice") return groups.every((group, index) => group.includes(parts[index]));
  const remaining = [...parts];
  return groups.every(group => {
    const index = remaining.findIndex(part => group.includes(part));
    if (index === -1) return false;
    remaining.splice(index, 1);
    return true;
  });
}

function createAnswerExplanation(question) {
  const shared = createSharedTipsheet(question.tip?.title || question.topic || "");
  if (question.tip?.example && !quizTipIsAnswerOnly(question, question.tip.example)) shared.workedExample(question.tip.example);
  if(question.tip?.concept) shared.appendProse(question.tip.concept);
  const visual = quizTipVisual(question.tip?.visual, question.id.startsWith("PM3-EX-FR-"));
  if (visual) shared.appendVisual(visual);
  shared.appendProse(question.explanation);
  shared.finishContent();
  shared.tip.setAttribute("aria-hidden", "false");
  const cleanup = equationScrollCleanup;
  equationScrollCleanup = () => { cleanup?.(); shared.tipScroll.disconnect(); };
  return shared.tip;
}

function textPart(value) {
  const text=String(value);
  if(/^[→+−×÷=<>≤≥≠]$/.test(text)||/^_{3,}$/.test(text)) return quizInlineSymbol(text);
  const item = document.createElement("span");
  item.textContent = text;
  return item;
}

// Exact short answers; properly grouped thousands separators are optional.
function quizTypedAnswerMatches(entered, expected) {
  const normalize = value => {
    const text = String(value).normalize("NFC").trim();
    return /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text) ? text.replace(/,/g, "") : text;
  };
  return expected != null && String(entered).trim() !== "" && normalize(entered) === normalize(expected);
}

// Only a question with an explicit comparison code may ignore case.
// Spelling and punctuation remain exact; capitalisation/punctuation tests can
// specify caseSensitive:true and punctuationSensitive:true without changing the default.
function quizQuestionAnswerMatches(question, entered, expected) {
  const comparison=question.answerComparison;
  if (!comparison) return quizTypedAnswerMatches(entered,expected);
  if (comparison.punctuationSensitive === false) throw new Error("Unsupported punctuation comparison.");
  if(expected == null || entered == null || !String(entered).trim())return false;
  const normalize=value=>{
    const text=String(value).normalize("NFC").trim();
    return comparison.caseSensitive===false?text.toLocaleLowerCase("en-GB"):text;
  };
  return normalize(entered)===normalize(expected);
}

const popupIcon=(name,size='var(--design-icon-size)',className='')=>'<svg viewBox="0 0 24 24" class="'+className+'" style="width:'+size+';height:'+size+';flex:none" fill="none" stroke="var(--design-icon)" stroke-width="var(--design-card-border)" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+({pin:'<path d="M9 3h6l-1 3v5l4 4H6l4-4V6L9 3ZM12 15v7"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',right:'<path d="m9 6 6 6-6 6"/>',up:'<path d="m6 15 6-6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>'}[name]||'')+'</svg>';
// Each scroll frame owns the existing fixed arrow row. Hidden arrows keep their slots.
function createScrollControls(body) {
  const footer = document.createElement("div");
  footer.className = "scroll-buttons";
  const buttons = [-1, 1].map(direction => {
    const button = document.createElement("button");
    const name = direction < 0 ? "up" : "down";
    button.type = "button";
    button.dataset.scroll = String(direction);
    button.setAttribute("aria-label", direction < 0 ? "Scroll up" : "Scroll down");
    button.setAttribute("data-scroll-unavailable", "");
    button.innerHTML = popupIcon(name);
    button.addEventListener("click", () => {
      if (button.disabled || button.hasAttribute("data-scroll-unavailable")) return;
      body.scrollBy({top: direction * 180, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
    });
    footer.append(button);
    return button;
  });
  const refresh = () => {
    const max = Math.max(0, body.scrollHeight - body.clientHeight);
    const top = Math.max(0, body.scrollTop);
    buttons[0].toggleAttribute("data-scroll-unavailable", top <= 1 || max <= 1);
    buttons[1].toggleAttribute("data-scroll-unavailable", max <= 1 || top >= max - 1);
  };
  const resize = new ResizeObserver(refresh);
  resize.observe(body);
  let observed = new Set();
  const observeContent = () => {
    const next = new Set(body.children);
    for (const child of observed) if (!next.has(child)) resize.unobserve(child);
    for (const child of next) if (!observed.has(child)) resize.observe(child);
    observed = next;
    refresh();
  };
  const changes = new MutationObserver(observeContent);
  changes.observe(body, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden", "aria-hidden", "class", "style"]});
  body.addEventListener("scroll", refresh, {passive: true});
  observeContent();
  return {footer, refresh, disconnect() {
    changes.disconnect();
    resize.disconnect();
    body.removeEventListener("scroll", refresh);
  }};
}

function makeMathQuiz(questions, key, owner) {
  equationScrollCleanup?.();
  const operation = EQUATION_BANKS[key],entry=quizCatalog.find(q=>q.id===operation.id);
  quizToolbarName.textContent = entry.name;
  const quiz = document.createElement("div");
  quiz.className = "math-quiz";
  quiz.dataset.subjectGroup = String(subjectGroup(entry.subject));

  const grid = document.createElement("div");
  grid.className = "math-quiz-grid";
  const answers = [];
  const {tip, tipBody, tipScroll, appendProse, appendVisual, workedExample, resetContent, finishContent} = createSharedTipsheet(operation.title);
  function revise(question) {
    resetContent();
    const step = equationTipStep(key, question);
    workedExample(step.worked);
    appendVisual(quizTipVisual(step.visual));
    appendProse(step.concept);
    appendProse(step.explanation);
    finishContent();
    tipBody.scrollTop = 0;
    tipScroll.refresh();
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
    input.inputMode = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.autocapitalize = "off";
    input.setAttribute("aria-label", "Missing number in " + operation.title.toLowerCase() + " equation");

    equation.append(
      question.blank === "a" ? input : textPart(question.a),
      textPart(operation.symbol),
      question.blank === "b" ? input : textPart(question.b),
      textPart("="),
      textPart(operation.result(question.a,question.b))
    );

    const mark = quizAnswerStatus();
    card.append(equation, mark);
    grid.append(card);
    answers.push(input);

    input.addEventListener("input", () => {
      if (!activeQuiz || activeQuiz.expired || activeQuiz.completed || activeQuiz.clockPaused || quizSaving) return;
      if (quizRemaining(activeQuiz) <= 0) { updateQuizClock(); return; }
      input.dataset.checked = "false";
      input.dataset.correct = "false";
      input.classList.remove("is-right", "is-wrong");
      mark.textContent = "";
      mark.removeAttribute("aria-label");
      const entered = input.value.trim();
      const expected = question.blank === "a" ? question.a : question.b;
      rememberQuizDraft(input,entered ? quizTypedAnswerMatches(entered,expected) : undefined);
    });

    input.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      if (!activeQuiz || activeQuiz.expired || activeQuiz.completed || activeQuiz.clockPaused || quizSaving) return;
      if (quizRemaining(activeQuiz) <= 0) { updateQuizClock(); return; }
      const entered = input.value.trim();
      if (!entered) return;

      const correctAnswer = question.blank === "a" ? question.a : question.b;
      const correct = quizTypedAnswerMatches(entered,correctAnswer);
      const state = correct ? "is-right" : "is-wrong";

      input.dataset.checked = "true";
      input.dataset.correct = String(correct);
      pm3RecordSubmittedAnswer(activeQuiz,question,correct);
      const current = answers.indexOf(input);
      const next = [...answers.slice(current + 1), ...answers.slice(0, current)]
        .find(answer => answer.dataset.checked !== "true");
      if (!next) {
        pauseQuizClock();
        if (activeQuiz.expired) return;
        answers.forEach(answer => { answer.readOnly = true; });
      }
      updateQuizProgress();
      input.classList.remove("is-right", "is-wrong");
      input.classList.add(state);
      setQuizAnswerStatus(mark, correct);
      revise(question);
      tip.setAttribute("aria-hidden", "false");
      // Each Equation answer creates a new SVG; apply the same fitted figure
      // and approved caption spacing as every other quiz tipsheet.
      fitQuizTipDiagrams(tip);
      tipScroll.refresh();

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
  const instructionText = textPart("Fill in each missing number and press Enter.");
  instructionText.className = "font-secondary-underline";
  instruction.append(instructionText);
  const questionPanel = document.createElement("div");
  questionPanel.className = "math-quiz-frame";
  const questionBody = document.createElement("div");
  questionBody.className = "wallet-scroll math-quiz-scroll";
  questionBody.append(grid);
  const questionScroll = createScrollControls(questionBody);
  questionPanel.append(instruction, questionBody, questionScroll.footer);
  quiz.append(questionPanel, tip);
  quizContent.replaceChildren(quiz);
  quizContent.scrollTop = 0;
  equationScrollCleanup = () => {
    questionScroll.disconnect();
    tipScroll.disconnect();
  };
  startQuiz(questions, answers, "equation",entry);
  activeQuiz.owner=owner;
  activeQuiz.history={attemptId:crypto.randomUUID(),subject:entry.subject,quizId:entry.id,topic:entry.name,level:entry.level,equationMasteryVersion:EQUATION_SETTINGS.masteryVersion,startedAt:activeQuiz.startedAt,answers:[]};
  questionScroll.refresh();
  tipScroll.refresh();
}

// The tipsheet uses the given quantities and the position of the missing number.
// For hundreds and larger, the diagram explicitly teaches with a smaller example.
function equationTipStep(key, {a,b,blank}) {
  const result=EQUATION_BANKS[key].result(a,b),first=blank==="a",direct=blank==="result"||blank==="c";
  const fmt=n=>Number(n).toLocaleString("en-GB"),beads=n=>fmt(n)+" "+(n===1?"bead":"beads"),people=n=>fmt(n)+" "+(n===1?"person":"people"),groups=n=>fmt(n)+" "+(n===1?"group":"groups");
  const total=key==="add"||key==="multiply"?result:a,smaller=total>=100;
  let sa=a,sb=b;
  if(smaller){
    if(key==="add"){sa=first?8:4;sb=first?4:8;}
    else if(key==="subtract"){sa=first?18:24;sb=first?6:14;}
    else if(key==="multiply"){sa=6;sb=8;}
    else{sa=24;sb=first?4:8;}
  }
  const sr=EQUATION_BANKS[key].result(sa,sb);
  let concept,explanation,calculation,worked,actual;
  const eq=(x,op,y,z)=>x+" "+op+" "+y+" = "+z;
  if(key==="add"){
    const given=first?sb:sa;
    if(direct){
      concept="**Addition** means putting two or more amounts together to make a total.";
      explanation="Put "+beads(sa)+" and "+beads(sb)+" together in the box. Count both groups to find how many beads there are altogether.";
      calculation=eq(a,"+",b,result);actual="Put "+fmt(a)+" and "+fmt(b)+" together to find their total.";
    }else{
      concept="We need "+beads(sr)+" altogether, but there "+(given===1?"is only ":"are only ")+beads(given)+" in the box. How many more beads do we need?";
      explanation="By **subtracting** the "+beads(given)+" we already have from the total of "+fmt(sr)+", we find how many beads are missing.";
      calculation=eq(result,"−",first?b:a,first?a:b);
      actual="Take away "+fmt(first?b:a)+" from "+fmt(result)+" to find the missing part.";
    }
  }else if(key==="subtract"){
    if(first){
      concept="Imagine taking "+beads(sb)+" out of a box and finding "+(sr===0?"no beads":beads(sr))+" left inside.";
      explanation="If you put the "+beads(sb)+" back into the box, you will have the same number of beads as you started with. This is why we use **addition** to find the missing number.";
      calculation=eq(result,"+",b,a);
      actual="Add "+fmt(b)+" to "+fmt(result)+" to find how many there were at the start.";
    }else if(direct){
      concept="**Subtraction** means taking an amount away from another amount.";
      explanation="Start with "+beads(sa)+". Take away "+beads(sb)+" and count how many beads are left in the box.";
      calculation=eq(a,"−",b,result);
      actual="Take away "+fmt(b)+" from "+fmt(a)+" to find how many are left.";
    }else{
      concept="There were "+beads(sa)+" in the box. Someone took some beads out, "+(sr===0?"leaving none behind.":"leaving only "+beads(sr)+" behind.");
      explanation="The **difference** between the two amounts tells us how many beads were taken away.";
      calculation=eq(a,"−",result,b);
      actual="Find the difference between "+fmt(a)+" and "+fmt(result)+".";
    }
  }else if(key==="multiply"){
    concept="**Multiplication** is a quicker way of adding equal groups together.";
    if(first){
      explanation="There "+(sr===1?"is ":"are ")+beads(sr)+" in the box. Make "+(sb===1?"groups of one bead":"groups of "+fmt(sb))+" until all the beads have been grouped. Count the groups to find the missing number.";
    }else if(direct){
      explanation="Make "+groups(sa)+" with "+beads(sb)+" in each. Add the equal groups together to find the total.";
    }else{
      explanation="There "+(sr===1?"is ":"are ")+beads(sr)+" in the box and "+groups(sa)+". Share the beads equally among the groups. Count the beads in one group to find the missing number.";
    }
    calculation=direct?eq(a,"×",b,result):eq(result,"÷",first?b:a,first?a:b);
    if(!smaller&&(direct||first)&&a>=2&&a<=9&&b<=10)worked=Array(a).fill(b).join(" + ")+" = "+result;
    actual=direct?"Multiply "+fmt(a)+" by "+fmt(b)+" to find the total.":first?"Divide "+fmt(result)+" by "+fmt(b)+" to find the number of groups.":"Divide "+fmt(result)+" by "+fmt(a)+" to find the amount in each group.";
  }else if(key==="divide"){
    if(first){
      concept="You want to share beads "+(sb===1?"with one person":"among "+people(sb))+", and each person needs to receive "+beads(sr)+".";
      explanation="We need "+groups(sb)+" of "+beads(sr)+". By using **multiplication**, we find out how many beads we need altogether.";
      calculation=eq(b,"×",result,a);
      actual="Multiply "+fmt(b)+" by "+fmt(result)+" to find the starting amount.";
    }else if(direct){
      concept="**Division** means sharing an amount equally.";
      explanation="Share "+beads(sa)+" "+(sb===1?"with one person":"among "+people(sb))+". Count the beads one person receives to find the amount in each group.";
      calculation=eq(a,"÷",b,result);
      actual="Share "+fmt(a)+" equally among "+fmt(b)+" to find the amount each receives.";
    }else{
      concept="You have "+beads(sa)+" to share, but each person receives "+(sr===1?"only one bead":beads(sr))+".";
      explanation="Share the beads "+(sr===1?"one at a time":fmt(sr)+" at a time")+" until there are none left. Count how many people have received "+(sr===1?"a bead":"beads")+". This is how we find the number of **equal groups**.";
      calculation=eq(a,"÷",result,b);
      actual="Divide "+fmt(a)+" by "+fmt(result)+" to find the number of people.";
    }
  }else throw new Error("Unknown Equation operation.");
  if(smaller){
    concept="The diagram uses a smaller example. "+concept;
    explanation+="\n\nThe same idea works with bigger numbers. "+actual;
  }
  return {concept,explanation,calculation,worked:worked||calculation,visual:["bead-method",key,{a:sa,b:sb,result:sr,blank:direct?"result":blank,smaller}]};
}
function validateEquationBank(bank,key) {
  if(!Array.isArray(bank)||bank.length!==EQUATION_SETTINGS.bankSize||
      new Set(bank.map(q=>q.id)).size!==bank.length)throw new Error("Missing distinct equations.");
  const operation=EQUATION_BANKS[key];
  if(!operation)throw new Error("Unknown Equation operation.");
  if(bank.some(q=>typeof q.id!=="string"||!["a","b"].includes(q.blank)||
      !Number.isSafeInteger(q.a)||!Number.isSafeInteger(q.b)||q.a<1||q.b<1||
      q.a>(key==="subtract"||key==="divide"?10000:9999)||
      q.b>(key==="add"||key==="subtract"?9999:1000)||
      ((key==="multiply"||key==="divide")&&q.b>9&&![10,100,1000].includes(q.b))||
      !Number.isSafeInteger(operation.result(q.a,q.b))||operation.result(q.a,q.b)<0))
    throw new Error("Invalid equations.");
}
// Ordinary digit levels use operands only; the approved special groups stay at the end.
function equationPracticeLevel(question,key) {
  if(((key==="subtract"||key==="divide")&&question.a===10000)||
      ((key==="multiply"||key==="divide")&&[10,100,1000].includes(question.b)))return 5;
  return Math.max(String(question.a).length,String(question.b).length);
}
function equationPassCount(question,key) {
  return equationPracticeLevel(question,key)===1?EQUATION_SETTINGS.foundationPassCount:EQUATION_SETTINGS.laterPassCount;
}
function selectEquationQuestions(bank,key,stats=new Map()) {
  validateEquationBank(bank,key);
  const limit=EQUATION_SETTINGS.questionsPerAttempt;
  // Each stable question ID is independent. A completed streak remains passed,
  // even if a later revision answer is wrong.
  const passed=q=>(stats.get(q.id)?.bestCorrectStreak||0)>=equationPassCount(q,key);
  const ranked=shufflePM3(bank).sort((a,b)=>defaultQuestionPriority(a,b,stats));
  const waiting=ranked.filter(q=>!passed(q)).sort((a,b)=>equationPracticeLevel(a,key)-equationPracticeLevel(b,key));
  const chosen=waiting.slice(0,limit);
  // Carry forward into the next level; only the final partially filled quiz
  // uses already passed questions. When none remain, this is the Default Algorithm.
  if(chosen.length<limit)chosen.push(...ranked.filter(passed).slice(0,limit-chosen.length));
  return shufflePM3(chosen);
}
async function loadMathQuiz(key, button) {
  if (activeQuiz && !activeQuiz.completed) return;
  resetQuizContent();
  const currentRun = quizRenderRun;
  const load = beginQuizLoadProgress(button, currentRun);
  let ready = false;
  const operation=EQUATION_BANKS[key],entry=quizCatalog.find(q=>q.id===operation?.id);
  try {
    const owner=signedInUserId;
    if(!owner||!operation||!entry)throw new Error("Equation bank unavailable.");
    const response=await fetch("./id/"+operation.file,{cache:"no-store"});
    if(!response.ok)throw new Error("Question IDs are unavailable.");
    const bank=await response.json();
    validateEquationBank(bank,key);
    if(currentRun!==quizRenderRun||owner!==signedInUserId)return;
    updateQuizLoadProgress(load,20);
    const history=await pm3ReadHistory(owner,progress=>updateQuizLoadProgress(load,progress),true);
    if(currentRun!==quizRenderRun||owner!==signedInUserId)return;
    const chosen=selectEquationQuestions(bank,key,history);
    updateQuizLoadProgress(load,90);
    makeMathQuiz(chosen,key,owner);
    ready=true;
  } catch (error) {
    if (currentRun !== quizRenderRun) return;
    quizContent.textContent = (entry?.name||"Math quiz")+" could not load. Please try again.";
  } finally {
    finishQuizLoadProgress(load, ready);
  }
}


window.addEventListener("resize", scaleFrame);
new ResizeObserver(alignStage3).observe(navigationStage);
// Clear the previous version's persisted session once on page startup.
clearSavedLogin();
if (document.readyState === "complete") initializeLogin();
else window.addEventListener("load", initializeLogin, { once: true });


/* Primary 3 shared non-equation form: independent questions and answer styles; no stage resizing. */
function shufflePM3(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const pick = Math.floor(Math.random() * (index + 1));
    [result[index], result[pick]] = [result[pick], result[index]];
  }
  return result;
}

// Shared Default Algorithm: unanswered first, least practised next, then higher
// incorrect-answer frequency. Random ties come from the preceding shuffle.
function defaultQuestionPriority(a,b,stats) {
  const x=stats.get(a.id)||{answered:0,wrong:0},y=stats.get(b.id)||{answered:0,wrong:0};
  return x.answered-y.answered||(y.answered?y.wrong/y.answered:0)-(x.answered?x.wrong/x.answered:0);
}
function selectPM3TopicQuestions(bank, topic, stats = new Map()) {
  const questions=bank.filter(q=>q.topic===topic);
  const limit=PM3_SETTINGS.questionsPerAttempt;
  if(questions.length<limit||new Set(questions.map(q=>q.id)).size!==questions.length)throw new Error("Each quiz needs at least fifteen unique questions.");
  const areas=new Map();
  for(const q of questions){
    const key=q.area||"existing-basics";
    if(!areas.has(key))areas.set(key,[]);
    areas.get(key).push(q);
  }
  if(areas.size>limit)throw new Error("Too many knowledge areas for a balanced quiz.");
  const get=q=>stats.get(q.id)||{answered:0,wrong:0};
  const selected=[],used=new Set(),byArea=new Map();
  const choose=key=>{
    const options=shufflePM3(areas.get(key).filter(q=>!used.has(q.id)));
    if(!options.length)return false;
    // Unanswered always comes first. After coverage, fewer submitted answers,
    // then the higher incorrect-answer frequency; random ties.
    options.sort((a,b)=>defaultQuestionPriority(a,b,stats));
    const q=options[0];selected.push(q);used.add(q.id);byArea.set(key,(byArea.get(key)||0)+1);return true;
  };
  for(const key of shufflePM3([...areas.keys()]))choose(key);
  while(selected.length<limit){
    let available=[...areas.keys()].filter(k=>areas.get(k).some(q=>!used.has(q.id)));
    if(!available.length)throw Error("Not enough distinct questions.");
    const hasUnanswered=k=>areas.get(k).some(q=>!used.has(q.id)&&get(q).answered===0);
    if(available.some(hasUnanswered))available=available.filter(hasUnanswered);
    const practice=k=>(areas.get(k).reduce((n,q)=>n+get(q).answered,0)+(byArea.get(k)||0))/areas.get(k).length;
    available=shufflePM3(available).sort((a,b)=>practice(a)-practice(b));
    choose(available[0]);
  }
  return shufflePM3(selected);
}

// One answered-question journal per attempt; no question is counted merely for showing it.
// Pending writes survive an exit and are private to the signed-in Google account.
var pm3HistoryQueues = new Map();
var pm3HistoryPending = new Map();
var pm3HistoryFolderCache = new Map();
var pm3JournalDriveIds = new Map();
const pm3HistoryTag = "pm3-answer-journal-v1";
const pm3DriveFiles = "https://www.googleapis.com/drive/v3/files";
const pm3HistoryKey = owner => "quiz-room-answer-journals-v1:" + owner;
function pm3Pending(owner) {
  const memory = pm3HistoryPending.get(owner) || {};
  try {
    const stored = JSON.parse(localStorage.getItem(pm3HistoryKey(owner)) || "{}");
    for (const [id,value] of Object.entries(stored)) {
      if (!memory[id] || value.answers?.length > memory[id].answers?.length) memory[id] = value;
    }
  } catch (error) {}
  pm3HistoryPending.set(owner,memory);
  return memory;
}
function pm3WritePending(owner, records) {
  pm3HistoryPending.set(owner,records);
  try {
    if (Object.keys(records).length) localStorage.setItem(pm3HistoryKey(owner),JSON.stringify(records));
    else localStorage.removeItem(pm3HistoryKey(owner));
  } catch (error) {}
}
async function pm3FindFolder(token, name, parent) {
  const q = "name = '"+name+"' and mimeType = 'application/vnd.google-apps.folder' and trashed = false" +
    (parent ? " and '"+parent+"' in parents" : "");
  const found = await scoreDriveRequest(pm3DriveFiles+"?q="+encodeURIComponent(q)+"&fields=files(id)&pageSize=100",token);
  if (found.files?.length) return found.files[0].id;
  const created = await scoreDriveRequest(pm3DriveFiles+"?fields=id",token,{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({name,mimeType:"application/vnd.google-apps.folder",...(parent?{parents:[parent]}:{})})
  });
  if(!created.id)throw new Error("Answer history folder unavailable.");
  return created.id;
}
async function pm3HistoryFolder(token,owner) {
  if(pm3HistoryFolderCache.has(owner))return pm3HistoryFolderCache.get(owner);
  const root = await pm3FindFolder(token,"Quiz Room");
  const id = await pm3FindFolder(token,"Answer History",root);
  pm3HistoryFolderCache.set(owner,id);
  return id;
}
function pm3JournalBody(record) {
  return {schemaVersion:1,kind:pm3HistoryTag,attemptId:record.attemptId,topic:record.topic,
    ...(record.subject?{subject:record.subject}:{}),...(record.quizId?{quizId:record.quizId}:{}),
    ...(record.level?{level:record.level}:{}),
    ...(record.level==="Equation"&&record.equationMasteryVersion===EQUATION_SETTINGS.masteryVersion?{equationMasteryVersion:record.equationMasteryVersion}:{}),startedAt:record.startedAt,answers:record.answers.map(x=>({questionId:x.questionId,correct:x.correct}))};
}
async function pm3SaveJournal(owner, token, attemptId) {
  let record=pm3Pending(owner)[attemptId];if(!record)return;
  if(signedInUserId!==owner)throw new Error("Reconnect to your original account.");
  if(!record.driveId){
    const generated=await scoreDriveRequest(pm3DriveFiles+"/generateIds?count=1&space=drive&type=files",token);
    if(!generated.ids?.[0])throw new Error("Answer history ID unavailable.");
    const records=pm3Pending(owner);record=records[attemptId];if(!record)return;
    record.driveId=generated.ids[0];pm3WritePending(owner,records);
  }
  pm3JournalDriveIds.set(owner+":"+attemptId,record.driveId);
  const snapshot=JSON.parse(JSON.stringify(record)),body=pm3JournalBody(snapshot);
  const upload="https://www.googleapis.com/upload/drive/v3/files",fileUrl=pm3DriveFiles+"/"+encodeURIComponent(snapshot.driveId);
  const patch=()=>scoreDriveRequest(upload+"/"+encodeURIComponent(snapshot.driveId)+"?uploadType=media&fields=id",token,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  let saved;
  try {
    // A reserved ID may already exist after an earlier interrupted save.
    saved=await patch();
  } catch(error){
    if(error.status!==404)throw error;
    const folder=await pm3HistoryFolder(token,owner);
    const boundary="quiz_history_"+snapshot.attemptId.replace(/[^a-zA-Z0-9]/g,"");
    const metadata={id:snapshot.driveId,name:(snapshot.subject&&snapshot.subject!=="Math"?snapshot.subject+" ":"")+(snapshot.level==="Equation"?"Equation ":"Primary 3 ")+snapshot.topic+" "+snapshot.attemptId+".json",mimeType:"application/json",parents:[folder],appProperties:{quizRoomHistory:pm3HistoryTag}};
    const multipart=["--"+boundary,"Content-Type: application/json; charset=UTF-8","",JSON.stringify(metadata),"--"+boundary,"Content-Type: application/json; charset=UTF-8","",JSON.stringify(body),"--"+boundary+"--",""].join("\r\n");
    try{
      saved=await scoreDriveRequest(upload+"?uploadType=multipart&fields=id",token,{method:"POST",headers:{"Content-Type":"multipart/related; boundary="+boundary},body:multipart});
    }catch(createError){
      if(createError.status!==409)throw createError;
      const existing=await scoreDriveRequest(fileUrl+"?alt=media",token);
      if(existing.kind!==pm3HistoryTag||existing.attemptId!==snapshot.attemptId)throw createError;
      // Never replace a longer journal, e.g. if another retry finished first.
      saved=existing.answers?.length>=body.answers.length?{id:snapshot.driveId}:await patch();
    }
  }
  if(saved.id!==snapshot.driveId)throw Error("Answer history was not confirmed.");
  const records=pm3Pending(owner),current=records[attemptId];
  if(current&&current.answers.length===snapshot.answers.length&&current.driveId===snapshot.driveId)delete records[attemptId];
  pm3WritePending(owner,records);
}
function pm3FlushHistory(owner, interactive=false) {
  if(!owner)return Promise.reject(new Error("Google account unavailable."));
  const previous=pm3HistoryQueues.get(owner)||Promise.resolve();
  const work=previous.catch(()=>{}).then(async()=>{
    if(signedInUserId!==owner)throw Error("Reconnect using the original Google account.");
    const ids=Object.keys(pm3Pending(owner));if(!ids.length)return;
    const token=interactive?await freshScoreToken():getSavedLogin();
    if(!token)throw Error("Answer history will sync when you reconnect.");
    for(const id of ids)await pm3SaveJournal(owner,token,id);
  });
  pm3HistoryQueues.set(owner,work);
  work.finally(()=>{if(pm3HistoryQueues.get(owner)===work)pm3HistoryQueues.delete(owner);}).catch(()=>{});
  return work;
}
function pm3RecordSubmittedAnswer(session,question,correct) {
  if(!session.history||!session.owner)return;
  if(session.history.answers.some(x=>x.questionId===question.id))return;
  session.history.answers.push({questionId:question.id,correct:correct===null?null:!!correct});
  const records=pm3Pending(session.owner),current=records[session.history.attemptId];
  records[session.history.attemptId]={...pm3JournalBody(session.history),...(current?.driveId?{driveId:current.driveId}:session.history.driveId?{driveId:session.history.driveId}:{})};
  // Retain the reserved Drive ID even when the previous snapshot has synced.
  const reserved=pm3JournalDriveIds.get(session.owner+":"+session.history.attemptId);
  if(!records[session.history.attemptId].driveId&&reserved)records[session.history.attemptId].driveId=reserved;
  pm3WritePending(session.owner,records);
  pm3FlushHistory(session.owner).catch(()=>{});
}
async function pm3ReadHistory(owner, reportProgress = () => {}, equationMastery = false) {
  const token=await freshScoreToken();
  reportProgress(30);
  await pm3FlushHistory(owner,true);
  if(owner!==signedInUserId)throw Error("Account changed.");
  reportProgress(40);
  const activeToken=getSavedLogin()||token;
  const q="appProperties has { key='quizRoomHistory' and value='"+pm3HistoryTag+"' } and trashed = false";
  const files=[];let page="";
  do{
    const r=await scoreDriveRequest(pm3DriveFiles+"?q="+encodeURIComponent(q)+"&fields="+encodeURIComponent("nextPageToken,files(id)")+"&pageSize=1000"+(page?"&pageToken="+encodeURIComponent(page):""),activeToken);
    files.push(...(r.files||[]));page=r.nextPageToken||"";
  }while(page);
  reportProgress(45);
  const journals=new Map(),attemptStarts=new Map();
  const collect=record=>{
    if(record?.kind!==pm3HistoryTag||typeof record.attemptId!=="string"||!Array.isArray(record.answers))return;
    // New Equation mastery starts at zero without deleting old trial journals.
    if(equationMastery){
      if(record.level!=="Equation"||record.equationMasteryVersion!==EQUATION_SETTINGS.masteryVersion)return;
      const started=Date.parse(record.startedAt);
      if(!Number.isFinite(started))throw new Error("Equation answer history has an invalid start time.");
      attemptStarts.set(record.attemptId,started);
    }
    const events=journals.get(record.attemptId)||new Map();
    for(const e of record.answers){if(typeof e.questionId==="string"&&(e.correct===true||e.correct===false||e.correct===null))events.set(e.questionId,e.correct);}
    journals.set(record.attemptId,events);
  };
  for(let i=0;i<files.length;i+=8){
    const batch=await Promise.all(files.slice(i,i+8).map(f=>scoreDriveRequest(pm3DriveFiles+"/"+encodeURIComponent(f.id)+"?alt=media",activeToken)));
    batch.forEach(collect);
    reportProgress(45 + 30 * Math.min(i + batch.length, files.length) / files.length);
  }
  Object.values(pm3Pending(owner)).forEach(collect);
  const stats=new Map();
  // The shared history remains unchanged for non-Equation quizzes.
  // Equation streaks follow separate quizzes in chronological order, rather
  // than Drive's arbitrary file order; duplicate attempt/ID entries count once.
  const ordered=equationMastery
    ?[...journals.entries()].sort(([a],[b])=>attemptStarts.get(a)-attemptStarts.get(b)||a.localeCompare(b)).map(([,events])=>events)
    :journals.values();
  for(const events of ordered)for(const [id,correct] of events){
    if(equationMastery&&correct===null)continue;
    const value=stats.get(id)||{answered:0,wrong:0};value.answered++;if(correct===false)value.wrong++;
    if(equationMastery){
      value.correctStreak=correct===true?(value.correctStreak||0)+1:0;
      value.bestCorrectStreak=Math.max(value.bestCorrectStreak||0,value.correctStreak);
    }
    stats.set(id,value);
  }
  reportProgress(80);
  return stats;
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
  element.setAttribute("fill", "var(--marker,var(--design-green-marker))");
  element.setAttribute("stroke", "var(--subject-colour,var(--accent,var(--design-green)))");
  element.setAttribute("stroke-width", "1.2");
  element.style.setProperty("fill", "var(--marker,var(--design-green-marker))");
  element.style.setProperty("stroke-width", "1.2");
  svg.append(element);
  return svg;
}

function quizAnswerStatus() {
  const status = document.createElement("span");
  status.className = "quiz-answer-status";
  status.setAttribute("role", "status");
  return status;
}

function setQuizAnswerStatus(status, correct, label = correct ? "Correct" : "Incorrect") {
  status.setAttribute("aria-label", label);
  status.textContent = label;
}

function pm3CanAnswer() {
  const session = activeQuiz;
  if(!session||session.kind!=="pm3-basics"||session.completed||session.expired||quizSaving||
     session.answers[session.currentIndex].dataset.checked==="true")return false;
  if(!session.clockPaused&&quizRemaining(session)<=0){updateQuizClock();return false;}
  return !session.clockPaused;
}

function pm3CommitAnswer(correct) {
  if (!pm3CanAnswer()) return;
  const session = activeQuiz;
  const answer = session.answers[session.currentIndex];
  answer.dataset.checked = "true";
  answer.dataset.correct = correct === null ? "ungraded" : String(correct);
  pm3RecordSubmittedAnswer(session,session.questions[session.currentIndex],correct);
  pauseQuizClock();
  if (session.expired) return;
  const tipSheet = quizContent.querySelector(".quiz-tip-sheet");
  if (tipSheet) {
    tipSheet.setAttribute("aria-hidden", "false");
  } else {
    quizContent.append(createAnswerExplanation(session.questions[session.currentIndex]));
    fitQuizTipDiagrams(quizContent);
  }
  quizContent.querySelectorAll("button, input").forEach(control => {
    if (control.dataset.scroll === undefined) control.disabled = true;
  });
  quizContent.querySelectorAll("textarea").forEach(field => { field.readOnly = true; });
  updateQuizProgress();
}

// Correct-answer guidance is separate from the learner's submitted status.
function quizCorrectAnswerUnderline(host) {
  const ns = "http://www.w3.org/2000/svg";
  host.classList.add("quiz-correction-anchor");
  const svg = document.createElementNS(ns, "svg");
  svg.classList.add("quiz-correction-underline");
  svg.setAttribute("aria-hidden", "true");
  const line = document.createElementNS(ns, "line");
  line.setAttribute("class", "quiz-correction-line");
  line.setAttribute("x1", "0");
  line.setAttribute("y1", "50%");
  line.setAttribute("x2", "100%");
  line.setAttribute("y2", "50%");
  svg.append(line);
  host.append(svg);
}
function quizCorrectAnswerText(value) {
  const label = document.createElement("span");
  label.className = "quiz-correction-text";
  label.textContent = String(value);
  label.setAttribute("role", "note");
  label.setAttribute("aria-label", "Correct answer: " + String(value));
  quizCorrectAnswerUnderline(label);
  return label;
}
function quizCorrectChoice(button) {
  quizCorrectAnswerUnderline(button.querySelector(".shared-focus-text") || button);
  const status = button.parentElement.querySelector(".quiz-answer-status");
  setQuizAnswerStatus(status, true, "Correct answer (not selected)");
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
    const mark = quizAnswerStatus();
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
      const isCorrect = option => question.type === "true-false"
        ? String(option).toLowerCase() === String(question.answer).trim().toLowerCase()
        : option === question.answer;
      const correct = isCorrect(value);
      button.classList.add(correct ? "is-right" : "is-wrong");
      setQuizAnswerStatus(mark, correct);
      if (!correct) {
        for (const option of choices.querySelectorAll("button")) {
          if (option !== button && isCorrect(option.dataset.value)) quizCorrectChoice(option);
        }
      }
      pm3CommitAnswer(correct);
    });
    const line = document.createElement("div");
    line.className = "math-basics-option-line";
    line.append(button, mark);
    choices.append(line);
  }
  return choices;
}

function pm3NormalizeWords(value){
  return String(value).normalize("NFC").toLowerCase().trim().replace(/[\-‐‑]/g," ").replace(/\s+/g," ");
}
function pm3TypingAnswer(question) {
  const frame = document.createElement("div");
  frame.className = "quiz-typed-answer";
  const row = document.createElement("div");
  row.className = "math-basics-input-row";
  const input = document.createElement("input");
  input.className = "math-quiz-answer math-basics-input";
  input.type = "text";
  const words=question.answerMode==="words";
  input.inputMode="text";
  input.autocomplete="off";
  input.spellcheck=false;
  input.autocapitalize="off";
  if(words)frame.style.setProperty("--quiz-answer-width","36em");
  input.setAttribute("aria-label", "Type your answer and press Enter");
  const mark = quizAnswerStatus();
  const grade = entered => words ? pm3NormalizeWords(entered) === pm3NormalizeWords(question.answer) :
    quizQuestionAnswerMatches(question,entered,question.answer);
  input.addEventListener("input", () => {
    const entered = input.value.trim();
    rememberPM3Draft(entered ? grade(entered) : undefined);
  });
  input.addEventListener("keydown", event => {
    if (event.key !== "Enter"||event.isComposing) return;
    event.preventDefault();
    const entered=input.value.trim();
    if(!pm3CanAnswer()||!entered)return;
    const correct=grade(entered);
    input.classList.add(correct ? "is-right" : "is-wrong");
    row.dataset.checkedAnswerText = input.value;
    setQuizAnswerStatus(mark, correct);
    if (!correct) frame.append(quizCorrectAnswerText(question.answer));
    pm3CommitAnswer(correct);
    input.blur();
  });
  row.append(input, mark);
  // A fixed unit is supplied explicitly by this question, never inferred.
  if(typeof question.answerUnit === "string" && question.answerUnit.trim()) {
    const unit = document.createElement("span");
    unit.className = "quiz-answer-unit";
    unit.id = "quiz-answer-unit";
    unit.textContent = question.answerUnit;
    input.setAttribute("aria-describedby", unit.id);
    row.append(unit);
  }
  frame.append(row);
  return frame;
}

// Fill-in-blanks: sentence contains [[blank]] for each entry in answer.
// Explicit newlines separate sentences; never infer breaks from punctuation.
// Each answer entry is a string or an array of accepted alternatives.
function pm3FillBlanksAnswer(question) {
  const lines = String(question.sentence || "").split(/\r?\n/).map(line => line.split("[[blank]]"));
  const blankCount = lines.reduce((count, parts) => count + parts.length - 1, 0);
  const expected = question.answer;
  if (!Array.isArray(expected) || !expected.length || blankCount !== expected.length) {
    throw new Error("Fill-in-the-blanks sentence and answers do not match.");
  }
  const frame = document.createElement("div");
  const multipleLines = lines.length > 1;
  frame.className = multipleLines ? "quiz-fill-sentences" : "quiz-fill-sentence";
  const fields = [];
  const mark = quizAnswerStatus();
  lines.forEach(parts => {
    const sentence = multipleLines ? document.createElement("div") : frame;
    if (multipleLines) sentence.className = "quiz-fill-sentence";
    parts.forEach((part, partIndex) => {
      if (part) {
        const text = document.createElement("span");
        addEnglishWordHints(text, part);
        sentence.append(text);
      }
      if (partIndex >= parts.length - 1) return;
      const index = fields.length;
      const alternatives = Array.isArray(expected[index]) ? expected[index] : [expected[index]];
      const length = Math.max(...alternatives.map(value => String(value).length));
      const stack = document.createElement("span");
      stack.className = "quiz-fill-stack";
      stack.style.setProperty("--quiz-blank-width", Math.max(4, Math.min(24, length + 2)) + "ch");
      const field = document.createElement("span");
      field.className = "quiz-fill-field";
      const input = document.createElement("input");
      input.type = "text";
      input.className = "math-quiz-answer";
      input.inputMode = "text";
      input.autocomplete = "off";
      input.spellcheck = false;
      input.autocapitalize = "off";
      input.setAttribute("aria-label", "Blank " + (index + 1));
      fields.push(input);
      input.addEventListener("input", () => {
        const attempted = fields.some(field => field.value.trim());
        const correct = fields.every((field,i) => field.value.trim() &&
          (Array.isArray(expected[i]) ? expected[i] : [expected[i]]).some(value => quizQuestionAnswerMatches(question,field.value,value)));
        rememberPM3Draft(attempted ? correct : undefined);
      });
      input.addEventListener("keydown", event => {
        if (event.key !== "Enter" || event.isComposing) return;
        event.preventDefault();
        if (!pm3CanAnswer()) return;
        const empty = fields.find(field => !field.value.trim());
        if (empty) { empty.focus(); return; }
        let correct = true;
        fields.forEach((field, i) => {
          const accepted = Array.isArray(expected[i]) ? expected[i] : [expected[i]];
          const matched = accepted.some(value => quizQuestionAnswerMatches(question,field.value,value));
          correct = correct && matched;
          field.setAttribute("aria-invalid", String(!matched));
          field.parentElement.dataset.checkedAnswerText = field.value;
          if (!matched) field.parentElement.parentElement.append(quizCorrectAnswerText(accepted[0]));
        });
        setQuizAnswerStatus(mark, correct);
        input.blur();
        pm3CommitAnswer(correct);
      });
      field.append(input);
      stack.append(field);
      sentence.append(stack);
    });
    if (multipleLines) frame.append(sentence);
  });
  frame.append(mark);
  return frame;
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
    if (pm3CanAnswer()) updateQuizProgress();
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
  const mark = quizAnswerStatus();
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
        const matched = placed[i] === question.answer[i];
        button.classList.add(matched ? "is-right" : "is-wrong");
        if (!matched) button.parentElement.append(quizCorrectAnswerText(question.answer[i]));
      });
      setQuizAnswerStatus(mark, correct);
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
      const slot = document.createElement("div");
      slot.className = "quiz-sort-slot";
      slot.append(button);
      targets.append(slot);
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
  const markers = [];
  for (const state of ["pending", "correct", "incorrect", "solution"]) {
    const marker = document.createElementNS(ns, "marker");
    marker.setAttribute("id", "quiz-match-arrow-" + state);
    marker.setAttribute("viewBox", "0 0 10 10");
    marker.setAttribute("refX", "10");
    marker.setAttribute("refY", "5");
    marker.setAttribute("markerUnits", "userSpaceOnUse");
    marker.setAttribute("orient", "auto");
    const arrow = document.createElementNS(ns, "path");
    arrow.setAttribute("d", "M0 0 L10 5 L0 10 Z");
    arrow.setAttribute("class", "quiz-match-arrow " + state);
    marker.append(arrow);
    defs.append(marker);
    markers.push(marker);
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
        (rect.top + rect.height / 2 - bounds.top) * height / bounds.height,
        rect.width / 2 * width / bounds.width];
    }
    // Use the same measured 10px dot size for the arrowhead; stop at each
    // dot's edge so the arrow points to the dot without covering it.
    const arrowSize = point(leftCells[0])[2] * 2;
    for (const marker of markers) {
      marker.setAttribute("markerWidth", String(arrowSize));
      marker.setAttribute("markerHeight", String(arrowSize));
    }
    function connectLine(left, right, state) {
      const [x,y,a] = point(leftCells[left]), [u,v,b] = point(rightCells[right]);
      const dx = u - x, dy = v - y, length = Math.hypot(dx, dy);
      if (length <= a + b) return;
      const ux = dx / length, uy = dy / length;
      const line = document.createElementNS(ns, "path");
      line.setAttribute("d", "M" + (x + ux * a) + " " + (y + uy * a) + " L" + (u - ux * b) + " " + (v - uy * b));
      line.setAttribute("class", "quiz-match-line " + state);
      line.setAttribute("marker-end", "url(#quiz-match-arrow-" + state + ")");
      group.append(line);
    }
    group.replaceChildren();
    if (submitted) {
      // A dotted correction only for an incorrect source. Draw it first
      // so the child's actual submitted connections remain clear on top.
      for (const [left,right] of connections) if (left !== right) connectLine(left,left,"solution");
      for (const [left,right] of connections) {
        const state = left === right ? "correct" : "incorrect";
        leftCells[left].querySelector(".quiz-match-anchor").className = "quiz-match-anchor " + state;
        rightCells[right].querySelector(".quiz-match-anchor").className = "quiz-match-anchor " + state;
        connectLine(left,right,state);
      }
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
    if (connections.size === pairs.length) area.checkAnswer();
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

// Shared two-frame question form. Other answer types can opt into this layout.
// Tip sheet rule for every subject: explain the concept in simple, child-friendly words,
// show a short worked example or useful visual, then explain why the answer is correct.
// Revision, not merely an answer key. Keep it concise, clear and specific to the question.
// All future quiz banks use tip.title, tip.concept, tip.visual and tip.example.
// A tip teaches the concept with a meaningful diagram, worked steps and the reason,
// using the shared tip sheet and subject colours. Keep questions and scoring separate.
function quizTipVisual(spec, showGuides = false, questionSide = false) {
  if (!Array.isArray(spec)) return null;
  const [kind, a, b, c] = spec;
  const ns = "http://www.w3.org/2000/svg";
  const el = (tag, attrs={}, content) => {
    const n=document.createElementNS(ns,tag);
    for (const [key,value] of Object.entries(attrs)) n.setAttribute(key,String(value));
    if(content!==undefined)n.textContent=String(content);
    return n;
  };
  const accent="var(--subject-colour,var(--accent,var(--design-green)))", edge=accent, ink=kind==="word-diagram"?"var(--teal)":"#252927", tint=kind==="word-diagram"?"var(--subject-colour,var(--marker))":"var(--marker,var(--design-green-marker))";
  const row=document.createElement("div");
  row.className="quiz-tip-figure";
  if(kind==="illustration"){
    // Local, bank-authored illustration reference. The same left-aligned fitted figure
    // wrapper holds the image; the answer frame and all SVG diagrams are unchanged.
    if(typeof a!=="string"||!/^assets\/illustrations\/(?:english|math)\/[a-z0-9-]+\.webp$/.test(a)||typeof b!=="string"||!b.trim())return null;
    const dimensions=c;
    if(!Array.isArray(dimensions)||dimensions.length!==2||!dimensions.every(n=>Number.isInteger(n)&&n>0))return null;
    const img=document.createElement("img");
    img.setAttribute("src",a);
    img.setAttribute("alt",b);
    img.setAttribute("width",dimensions[0]);
    img.setAttribute("height",dimensions[1]);
    row.append(img);
    return row;
  }
  const svg=el("svg",{viewBox:"0 0 170 120",role:"img","aria-label":kind.replace(/-/g," ")+": "+JSON.stringify(spec.slice(1))});
  const g=el("g",{fill:"none",stroke:"none"});
  svg.append(g);
  const add=(tag,attrs,value)=>g.append(el(tag,attrs,value));
  // The SVG viewBox is scaled by the shared Normal font (8 internal units per label).
  const label=(x,y,value,anchor="middle")=>{
    const node=el("text",{x,y,fill:ink,stroke:"none","font-size":8,"text-anchor":anchor});
    const parts=(value===undefined?"":String(value)).split(/([+−×÷=<>≤≥≠→])/g);
    if(parts.length===1)node.textContent=parts[0];
    else for(const part of parts)if(part)node.append(el("tspan",/^[+−×÷=<>≤≥≠→]$/.test(part)?{fill:accent}:{},part));
    g.append(node);
    return node;
  };
  // Captions are not tick marks, axes or functional labels. Keep their existing
  // positions unless the painted text needs more clearance from its graphic.
  let nextCaption=0;
  const caption=(x,y,value,edge,side="below",group="caption-"+nextCaption++)=>{
    const node=label(x,y,value);
    node.setAttribute("data-quiz-caption-group",group);
    node.setAttribute("data-quiz-caption-edge",edge);
    node.setAttribute("data-quiz-caption-side",side);
    return node;
  };
  const line=(x1,y1,x2,y2,stroke=edge,extra={})=>add("line",{x1,y1,x2,y2,stroke,"stroke-width":1,...extra});
  const rect=(x,y,width,height,fill=tint,extra={})=>add("rect",{x,y,width,height,fill,stroke:edge,"stroke-width":0.8,...extra});
  if(kind==="word-diagram"){
    // Shared, bank-authored schematic diagrams; no image files or embedded HTML.
    // A fixed set of SVG primitives reuses the existing subject palette, labels,
    // caption gaps and fitted tipsheet figure. The rest of the renderer is unchanged.
    if(typeof a!=="string"||!Array.isArray(b))return null;
    svg.setAttribute("aria-label",a);
    const colours={none:"none",ink,tint,paper:"var(--paper)"};
    const paint=role=>Object.prototype.hasOwnProperty.call(colours,role)?colours[role]:"none";
    const outline={stroke:accent,"stroke-width":1,"stroke-linecap":"round","stroke-linejoin":"round"};
    for(const part of b){
      const [shape,...v]=part;
      if(shape==="label")label(v[0],v[1],v[2]);
      else if(shape==="caption")caption(v[0],v[1],v[2],v[3]);
      else if(shape==="line")line(v[0],v[1],v[2],v[3],accent,{"stroke-linecap":"round"});
      else if(shape==="circle")add("circle",{cx:v[0],cy:v[1],r:v[2],fill:paint(v[3]),...outline});
      else if(shape==="ellipse")add("ellipse",{cx:v[0],cy:v[1],rx:v[2],ry:v[3],fill:paint(v[4]),...outline});
      else if(shape==="rect")add("rect",{x:v[0],y:v[1],width:v[2],height:v[3],fill:paint(v[4]),...outline});
      else if(shape==="path")add("path",{d:v[0],fill:paint(v[1]),...outline});
    }
    row.append(svg);return row;
  }
  // The approved diagram style uses subject-colour outlines, grids and scales.
  // Keep numeric labels in normal ink and keep the local raster illustrations unchanged.
  const white="#ffffff", soft="var(--marker,var(--design-green-marker))";
  const fmt=n=>Number(n).toLocaleString("en-GB",{maximumFractionDigits:8});
  const path=(d,fill="none",stroke=edge,width=.9,extra={})=>add("path",{d,fill,stroke,"stroke-width":width,"stroke-linecap":"round","stroke-linejoin":"round",...extra});
  const arrow=(x1,y1,x2,y2,colour=edge,width=1.15)=>{
    line(x1,y1,x2,y2,colour,{"stroke-width":width,"stroke-linecap":"round"});
    const t=Math.atan2(y2-y1,x2-x1),l=3.5;
    path(`M ${x2-l*Math.cos(t-.48)} ${y2-l*Math.sin(t-.48)} L ${x2} ${y2} L ${x2-l*Math.cos(t+.48)} ${y2-l*Math.sin(t+.48)}`,"none",colour,width);
  };
  const circ=(cx,cy,r,fill=soft,stroke=edge,width=.65)=>add("circle",{cx,cy,r,fill,stroke,"stroke-width":width});
  const done=()=>{row.append(svg);return row;};
  const useBox=(w,h)=>svg.setAttribute("viewBox",`0 0 ${w} ${h}`);
  function clockDrawing(cx,cy,r,h,m,small=false,seconds=false){
    circ(cx,cy,r+2,soft,edge,1.1);
    circ(cx,cy,r,white,edge,.95);
    for(let j=0;j<60;j++){
      const t=j*Math.PI/30,len=j%5===0?r*.11:r*.045;
      line(cx+(r-len)*Math.sin(t),cy-(r-len)*Math.cos(t),cx+r*Math.sin(t),cy-r*Math.cos(t),edge,{"stroke-width":j%5===0?.9:.38});
    }
    for(let j=1;j<=12;j++){
      if(small&&r<21&&j%3!==0)continue;
      const t=j*Math.PI/6,n=label(cx+(r-r*.24)*Math.sin(t),cy-(r-r*.24)*Math.cos(t)+2.3,j);
      if(small)n.setAttribute("font-size",r<21?5.5:6.5);
    }
    for(const [v,len,weight] of [[(h%12+m/60)/12,r*.51,small?1.5:2.6],[m/60,r*.79,small?1:1.6]]){
      const t=v*2*Math.PI;line(cx,cy,cx+len*Math.sin(t),cy-len*Math.cos(t),ink,{"stroke-width":weight,"stroke-linecap":"round"});
    }
    if(seconds){line(cx,cy,cx,cy-r*.88,accent,{"stroke-width":1.1});path(`M ${cx-r*.67} ${cy-r*.75} A ${r*1.02} ${r*1.02} 0 1 1 ${cx-r*.79} ${cy-r*.62}`,"none",accent,1.1);arrow(cx-r*.79,cy-r*.62,cx-r*.65,cy-r*.76,accent);}
    circ(cx,cy,small?.9:1.5,ink,ink,.3);
  }
  function rulerDrawing(step,level,max,unit="cm"){
    const x0=12,x1=157,y=45,dx=(x1-x0)/max,point=x0+dx*level;
    rect(x0-3,y,x1-x0+6,21,white,{rx:1.5,"stroke-width":1});
    rect(x0-2,y+17,x1-x0+4,3,soft,{stroke:"none"});
    for(let j=0;j<=max;j++){const x=x0+j*dx;line(x,y,x,y+(j%2===0||j===max?8:5),edge,{"stroke-width":j%2===0?.8:.5});if(j%2===0||j===max)label(x,y+14+2,j*step);}
    if(unit==="cm"){
      line(x0,y-9,point,y-9,questionSide?edge:accent,{"stroke-width":2.7,"stroke-linecap":"round"});
      line(x0,y-13,x0,y-5,edge,{"stroke-width":.9});line(point,y-13,point,y-5,edge,{"stroke-width":.9});
    }else{
      // A marked pointer on a linear measuring scale, not a guessed dial angle.
      path(`M ${point-3} ${y-9} L ${point+3} ${y-9} L ${point} ${y-1} Z`,accent,edge,.7);
    }
    label(x1,y+31,unit,"end");
  }
  function jugDrawing(step,level,max){
    // Identical vessel outline and graduation pitch in question and tipsheet.
    const x=40,y0=104,dy=8.7,surface=y0-level*dy;
    path("M 111 32 C 128 27 141 36 141 52 L 141 72 Q 141 88 111 87 L 111 81 Q 135 83 135 69 L 135 52 Q 135 37 111 39 Z",white,edge,1.2);
    const body="M 40 15 L 30 8 Q 31 18 40 26 L 40 101 Q 40 108 48 109 L 104 109 Q 111 108 111 101 L 111 15 Z";
    path(body,white,edge,1.3);rect(x+.7,surface,69.6,y0-surface,soft,{stroke:"none"});
    line(x+.7,surface,110.3,surface,accent,{"stroke-width":1.6});
    path(body,"none",edge,1.25);path("M 42 24 L 108 24 M 44 95 L 44 101 Q 44 105 49 105","none",edge,.5);
    label(108,13,"mL","end");
    for(let j=0;j<=max;j++){const y=y0-dy*j,major=j%2===0||j===max;line(111,y,major?101:105,y,edge,{"stroke-width":major?.8:.5});if(major)label(98,y+2.4,j*step,"end");}
  }
  function tray(x,y,w,h,count,used=false){
    rect(x,y,w,h,white,{rx:2.5,"stroke-width":.9});
    const cols=Math.min(5,count),rows=Math.ceil(count/cols),p=Math.min((w-5)/cols,(h-4)/rows,5.2),r=Math.min(p*.34,1.7);
    for(let j=0;j<count;j++){const cx=x+w/2+(j%cols-(cols-1)/2)*p,cy=y+h/2+(Math.floor(j/cols)-(rows-1)/2)*p;circ(cx,cy,r,used?white:soft,edge,.35);if(used)line(cx-r,cy-r,cx+r,cy+r,edge,{"stroke-width":.4});}
  }
  function paperCards(values,heads,highlight=-1,highlightRow=-1){
    const cols=heads.length,rows=values.length,w=164/cols,x0=3,top=8,dy=15;
    let bottom=top+19+dy*rows;
    rect(x0,top,164,bottom-top,white,{rx:2,"stroke-width":1});
    if(highlightRow>=0)rect(x0+.4,top+19+highlightRow*dy+.4,163.2,dy-.8,soft,{stroke:"none"});
    for(let i=0;i<cols;i++){
      const xx=x0+w*i;
      rect(xx+.4,top+.4,w-.8,18.2,i===highlight?accent:soft,{stroke:"none"});
      if(i)line(xx,top,xx,bottom,edge,{"stroke-width":.6});
      const words=String(heads[i]).split(" "),fs=words.some(v=>v.length>11)?6.5:7;
      if(words.length>1&&String(heads[i]).length>11){label(xx+w/2,top+7,words[0]).setAttribute("font-size",fs);label(xx+w/2,top+15,words.slice(1).join(" ")).setAttribute("font-size",fs);}
      else label(xx+w/2,top+11.5,heads[i]).setAttribute("font-size",fs);
      for(let j=0;j<rows;j++){
        if(i===0)line(x0,top+19+j*dy,x0+164,top+19+j*dy,edge,{"stroke-width":.5});
        const labelNode=label(xx+w/2,top+29+j*dy,values[j][i]??"");
        if(i===highlight||j===highlightRow)labelNode.setAttribute("font-weight","600");
        if(String(values[j][i]??"").length>Math.max(7,Math.floor(w/4)))labelNode.setAttribute("font-size",6.5);
      }
    }
    return bottom;
  }
  function partModel(values,highlight=-1){
    const sum=values.reduce((x,y)=>x+y,0),x0=6,w=158,top=42;
    if(!(sum>0))return;
    let x=x0;
    values.forEach((v,i)=>{
      const width=w*v/sum;
      if(width>0)rect(x,top,width,23,i===highlight?soft:white,{"stroke-width":.9});
      // Tiny proportional parts keep their exact width; labels go above/below the bar.
      if(width>=Math.max(14,fmt(v).length*4.2))label(x+width/2,top+14,fmt(v));
      else {const cx=x+width/2,anchor=i===0?"start":"end";line(cx,top+23,cx,top+28,edge,{"stroke-width":.6});label(cx,top+37,fmt(v),anchor).setAttribute("font-size",7);}
      x+=width;
    });
    line(x0,top-7,x0+w,top-7,edge,{"stroke-width":.7});line(x0,top-10,x0,top-4);line(x0+w,top-10,x0+w,top-4);
    label(85,top-13,"Total: "+fmt(sum));
  }
  function grouped(count,size){
    const group="grouped-summary";
    if(count<=9&&size<=12){
      const cols=Math.min(3,count),rows=Math.ceil(count/cols),w=48,h=23,x0=(170-cols*w)/2;
      for(let i=0;i<count;i++){
        const x=x0+(i%cols)*w,y=7+Math.floor(i/cols)*(h+8);
        tray(x+2,y,w-4,h,size);
        const number=label(x+w/2,y+h+7,fmt(size));
        number.setAttribute("font-size",6.7);
        if(Math.floor(i/cols)===rows-1)number.setAttribute("data-quiz-caption-anchor",group);
      }
      const baseline=7+(rows-1)*(h+8)+h+7;
      caption(85,baseline,`${fmt(count)} groups of ${fmt(size)}`,baseline,"below",group);
    }else{
      const draw=Math.min(3,count),w=43,x0=draw===1?63:7;
      for(let i=0;i<draw;i++){const x=x0+i*48;rect(x,27,w,30,white,{rx:3,"stroke-width":1});rect(x+1,28,w-2,7,soft,{stroke:"none"});label(x+w/2,46,fmt(size));}
      if(count>draw)label(158,45,"…");
      caption(85,57.5,`${fmt(count)} equal groups`,57.5,"below",group);
      caption(85,71.5,`${fmt(size)} in each group`,57.5,"below",group);
    }
  }
  // Maths teaching diagrams: information is taken from the actual bank entry,
  // not from a decorative replacement picture.
  const emphasis=(node)=>{node.setAttribute("fill",accent);node.setAttribute("font-weight","600");return node;};
  const markedNumber=(x,y,n,highlight)=>{
    const chars=String(n).split(""),node=label(x,y,"");
    let di=0;
    chars.forEach(ch=>{const selected=ch!==","&&highlight(di++);node.append(el("tspan",selected?{fill:accent,"font-weight":"600"}:{},ch));});
    return node;
  };
  const shortLines=(x,y,value,max=18,fs=7)=>{
    const words=String(value).split(" "),lines=[];let s="";
    for(const word of words){if(s&&(s+" "+word).length>max){lines.push(s);s=word;}else s+=(s?" ":"")+word;}
    if(s)lines.push(s);
    lines.forEach((v,i)=>label(x,y+(i-(lines.length-1)/2)*8,v).setAttribute("font-size",fs));
  };
  if(kind==="pattern-guide"){
    const w=a.length===2?62:43,gap=a.length===2?28:18,x0=(170-(a.length*w+(a.length-1)*gap))/2;
    const digits=a.map(n=>String(n)),length=Math.max(...digits.map(s=>s.length));
    const aligned=digits.map(s=>s.padStart(length," "));
    const changes=Array.from({length},(_,i)=>new Set(aligned.map(s=>s[i])).size>1);
    a.forEach((n,i)=>{
      const x=x0+i*(w+gap);
      rect(x,28,w,25,white,{rx:2,stroke:c&&i===c.error?accent:edge,"stroke-width":c&&i===c.error?1.5:.8});
      markedNumber(x+w/2,43,fmt(n),j=>changes[length-digits[i].length+j]);
      if(i<a.length-1){arrow(x+w+1,40,x+w+gap-1,40,accent,.85);label(x+w+gap/2,24,(b<0?"−":"+")+fmt(Math.abs(b))).setAttribute("font-size",7);}
    });
    if(c)caption(85,66,fmt(c.original)+" breaks the rule",54);
    return done();
  }
  if(kind==="number-reading"||kind==="place-focus"){
    const items=kind==="number-reading"?a:a.map((head,i)=>[head,b[i],c[i]]);
    const w=164/items.length,top=8,x0=3,focus=kind==="place-focus"?spec[4]:[];
    rect(x0,top,164,62,white,{rx:2});
    items.forEach(([head,digit,value],i)=>{
      const x=x0+i*w,m=x+w/2,selected=focus.includes(i);
      rect(x+.4,top+.4,w-.8,21.4,soft,{stroke:"none"});
      if(selected)rect(x+.4,top+22,w-.8,39.6,soft,{stroke:"none"});
      if(i)line(x,top,x,top+62,edge,{"stroke-width":.65});
      shortLines(m,top+13,head,Math.max(7,Math.floor(w/3.5)),6.75);
      const number=label(m,top+35,digit);number.setAttribute("font-size",11);if(selected)emphasis(number);
      shortLines(m,top+53,value,Math.max(7,Math.floor(w/3.5)),7);
    });
    line(x0,top+22,x0+164,top+22,edge,{"stroke-width":.6});
    line(x0,top+40,x0+164,top+40,edge,{"stroke-width":.6});
    return done();
  }
  if(kind==="pair-guide"){
    let start=8;
    if(b!==null){const n=String(b);markedNumber(85,15,n,i=>i===n.replace(/,/g,"").length-1).setAttribute("font-size",12);label(85,27,"Look at the last digit.");start=35;}
    const pairs=Math.floor(a/2),extra=a%2,total=pairs+extra,col=Math.min(4,Math.max(total,1)),x0=(170-col*34)/2;
    for(let i=0;i<total;i++){
      const x=x0+i%col*34,y=start+Math.floor(i/col)*23;
      const leftover=i>=pairs;
      rect(x+1,y,32,17,"none",{rx:7,stroke:leftover?accent:edge,"stroke-width":leftover?1.2:.65,"stroke-dasharray":leftover?"2 1":"none"});
      if(leftover)circ(x+17,y+8.5,3.6,accent,edge,.5);
      else [10,24].forEach(o=>circ(x+o,y+8.5,3.6,soft,edge,.5));
    }
    if(total===0)label(85,start+13,"0 circles");
    const bottom=total?start+Math.floor((total-1)/col)*23+17:start+15;
    caption(85,bottom+12,pairs+" "+(pairs===1?"pair":"pairs")+" · "+(extra?"One left over":"None left over"),bottom);
    return done();
  }
  if(kind==="ones-guide"){
    const w=164/a.length;
    a.forEach((value,i)=>{const x=3+i*w;rect(x+2,14,w-4,29,white,{rx:2});markedNumber(x+w/2,31,value,j=>j===String(value).replace(/,/g,"").length-1);caption(x+w/2,56,Number(String(value).slice(-1))%2?"Odd":"Even",43.5);});
    return done();
  }
  if(kind==="rounding-guide"){
    const x=15,w=140,y=49,mid=(b+c)/2,actual=x+w*(a-b)/(c-b),end=spec[4]===b?x:x+w;
    line(x,y,x+w,y,edge,{"stroke-width":.8});
    [x,x+w/2,x+w].forEach(t=>line(t,y-4,t,y+4,edge));
    label(x,y+14,fmt(b));label(x+w,y+14,fmt(c));
    label(x+w/2,y+14,fmt(mid));label(x+w/2,y+24,"Halfway").setAttribute("font-size",6.7);
    line(actual,y-14,actual,y-4,accent,{"stroke-width":1.1});circ(actual,y,2.4,accent,edge,.55);
    emphasis(label(actual,y-17,fmt(a)));
    if(Math.abs(actual-end)>1)arrow(actual, y-7,end,y-7,accent,1.2);
    return done();
  }
  if(kind==="fraction-strips"){
    const x=37,w=122,h=12;
    a.forEach(([num,den,name],i)=>{const y=8+i*23;label(29,y+8.5,name,"end");for(let j=0;j<den;j++)rect(x+j*w/den,y,w/den,h,j<num?soft:white,{"stroke-width":.65});});
    return done();
  }
  if(kind==="grid-guide"){
    const d=6,x=55,y=8,whole=Math.floor(a/10),extra=a%10;
    for(let j=0;j<100;j++)rect(x+j%10*d,y+Math.floor(j/10)*d,d,d,j<a?tint:white,{"stroke-width":.35});
    if(whole)rect(x,y,60,whole*d,"none",{stroke:accent,"stroke-width":1.1});
    if(extra)rect(x,y+whole*d,extra*d,d,"none",{stroke:accent,"stroke-width":1.1});
    caption(85,81,[whole?whole+" full "+(whole===1?"row":"rows"):"",extra?extra+" "+(extra===1?"square":"squares"):""].filter(Boolean).join(" + ")||"No shaded squares",68.5);
    return done();
  }
  if(kind==="measure-guide"){
    if(a==="mL"){
      jugDrawing(b,c,spec[4]);const y=104-c*8.7;arrow(23,y,40,y,accent,.8);emphasis(label(20,y+2.5,fmt(b*c),"end"));
    }else{
      rulerDrawing(b,c,spec[4],a);
      const x=12+145*c/spec[4];emphasis(caption(x,25,fmt(b*c)+" "+a,32,"above"));
    }
    return done();
  }
  if(kind==="clock-guide"){
    clockDrawing(85,56,45,a,b);
    const t=b*Math.PI/30;
    if(b){path("M 85 6 A 50 50 0 "+(b>30?1:0)+" 1 "+(85+50*Math.sin(t))+" "+(56-50*Math.cos(t)),"none",accent,1.1);}
    line(85,56,85+35.55*Math.sin(t),56-35.55*Math.cos(t),accent,{"stroke-width":1.8,"stroke-linecap":"round"});
    circ(85,56,1.5,ink,ink,.3);
    caption(85,119,b+" "+(b===1?"minute":"minutes")+" past the hour",107);
    return done();
  }
  if(kind==="table-guide"){paperCards(b,a,-1,c);return done();}
  if(kind==="shape-count"){
    const pts={triangle:[[60,7],[114,93],[6,93]],rectangle:[[8,22],[112,22],[112,78],[8,78]],square:[[20,10],[100,10],[100,90],[20,90]],pentagon:[[60,5],[113,43],[93,95],[27,95],[7,43]],hexagon:[[35,6],[85,6],[115,50],[85,94],[35,94],[5,50]]}[a];
    if(!pts){add("ellipse",{cx:85,cy:60,rx:a==="circle"?40:50,ry:a==="circle"?40:28,fill:soft,stroke:edge,"stroke-width":1.2});caption(85,114,b==="corners"?"No corners":"No straight sides",a==="circle"?101:89);return done();}
    const coords=pts.map(([x,y])=>[x+25,y+10]);
    add("polygon",{points:coords.map(p=>p.join(",")).join(" "),fill:soft,stroke:edge,"stroke-width":1.2});
    coords.forEach(([x,y],i)=>{
      const [xx,yy]=coords[(i+1)%coords.length],mx=b==="corners"?x:(x+xx)/2,my=b==="corners"?y:(y+yy)/2;
      if(b==="corners")circ(x,y,2.6,accent,edge,.5);
      else line(x,y,xx,yy,accent,{"stroke-width":1.7});
      const angle=Math.atan2(my-60,mx-85);emphasis(label(mx+9*Math.cos(angle),my+9*Math.sin(angle)+2.5,i+1));
    });
    return done();
  }
  if(kind==="shape-examples"){
    const n={triangle:3,square:4,rectangle:4,pentagon:5,hexagon:6}[a];
    [28,85,142].forEach((cx,i)=>{
      const cy=45;
      if(!n){add("ellipse",{cx,cy,rx:a==="oval"?21:18,ry:a==="oval"?12:18,fill:soft,stroke:edge,"stroke-width":1.1});return;}
      let pts;
      if(a==="rectangle"||a==="square"){
        const w=a==="rectangle"?20:15,h=a==="rectangle"?11:15;
        pts=[[-w,-h],[w,-h],[w,h],[-w,h]];
      }else if(a==="triangle"){pts=i===1?[[0,-21],[19,15],[-10,15]]:[[0,-20],[19,15],[-19,15]];}
      else pts=Array.from({length:n},(_,j)=>[19*Math.cos(-Math.PI/2+2*Math.PI*j/n),19*Math.sin(-Math.PI/2+2*Math.PI*j/n)]);
      const t=i===0?0:i===1?.35:.8;
      add("polygon",{points:pts.map(([x,y])=>[cx+x*Math.cos(t)-y*Math.sin(t),cy+x*Math.sin(t)+y*Math.cos(t)].join(",")).join(" "),fill:soft,stroke:edge,"stroke-width":1.1});
    });
    caption(85,90,n?n+" straight sides":"A curved edge",72);
    return done();
  }
  if(kind==="thousand-groups"){
    for(let i=0;i<10;i++){const x=3+(i%5)*33,y=10+Math.floor(i/5)*29;rect(x,y,31,24,soft,{rx:1.5});label(x+15.5,y+14.5,"1,000").setAttribute("font-size",7);}
    caption(85,79,"10 groups of 1,000",63.5);return done();
  }
  if(kind==="solid-net"){
    const w=a==="cube"?23:32,h=23,d=a==="cube"?23:18,x=(170-2*(w+d))/2,y=40;
    const faces=[[x,y,w,h],[x+w,y,d,h],[x+w+d,y,w,h],[x+2*w+d,y,d,h],[x,y-d,w,d],[x,y+h,w,d]];
    faces.forEach(([px,py,pw,ph],i)=>{rect(px,py,pw,ph,i===0?soft:white,{"stroke-width":.8});label(px+pw/2,py+ph/2+2.5,i+1);});
    caption(85,y+h+d+13,"Six flat faces",y+h+d+.5);
    return done();
  }
  if(kind==="bead-method"){
    // One box-and-beads teaching language. Solid outlines mark known quantities;
    // dotted marks show the part to be worked out or an individual share.
    const op=a,m=b,first=m.blank==="a",direct=m.blank==="result",top=m.smaller?35:23;
    const given=n=>fmt(n)+" "+(n===1?"bead":"beads");
    const small=(node)=>{node.setAttribute("font-size",7);return node;};
    const focus=node=>{node.setAttribute("fill",accent);node.setAttribute("font-weight","600");return node;};
    if(m.smaller)small(label(85,4,"Smaller example"));
    const title=(value)=>{const node=caption(85,top-12,value,top-.75,"above");return value.length>36?small(node):node;};
    const foot=(value,y,em=false)=>{const node=caption(85,y+14,value,y+.75);if(em)focus(node);return node;};
    const box=(x,y,w,h,dotted=false,highlight=false)=>rect(x,y,w,h,"none",{rx:1.8,stroke:edge,"stroke-width":highlight?1.3:.8,...(dotted?{"stroke-dasharray":"2.3 1.7"}:{})});
    const field=(x,y,w,h,count,unknown=()=>false,removed=()=>false)=>{
      if(count===0){small(label(x+w/2,y+h/2+2,"No beads"));return;}
      // The dimensions adapt, never the number of dots. Keep the picture compact
      // even for a two-digit number of individual beads.
      let cols=Math.max(1,Math.min(15,Math.ceil(Math.sqrt(count*w/h)))),rows=Math.ceil(count/cols);
      cols=Math.ceil(count/rows);
      const pitch=Math.min((w-4)/cols,(h-4)/rows,10),r=Math.min(3.7,pitch*.33);
      const x0=x+w/2-(cols-1)*pitch/2,y0=y+h/2-(rows-1)*pitch/2;
      for(let i=0;i<count;i++){
        const cx=x0+Math.floor(i/rows)*pitch,cy=y0+(i%rows)*pitch,miss=unknown(i),taken=removed(i);
        add("circle",{cx,cy,r,fill:miss?white:soft,stroke:edge,"stroke-width":.55,"data-quiz-bead":miss?"dotted":"solid",...(miss?{"stroke-dasharray":Math.max(.45,r*.6)+" "+Math.max(.4,r*.5)}:{})});
        if(taken)line(cx-r,cy+r,cx+r,cy-r,edge,{"stroke-width":.7});
      }
    };
    const person=(x,y,s,dotted=false)=>{
      const props=dotted?{"stroke-dasharray":"1.4 1"}:{};
      add("circle",{cx:x,cy:y+2.3*s,r:2.2*s,fill:white,stroke:edge,"stroke-width":.75,...props});
      path("M "+(x-4*s)+" "+(y+10*s)+" Q "+(x-4*s)+" "+(y+5.5*s)+" "+x+" "+(y+5.5*s)+" Q "+(x+4*s)+" "+(y+5.5*s)+" "+(x+4*s)+" "+(y+10*s)+" Z",white,edge,.75,props);
    };
    if(op==="add"&&!direct){
      const known=first?m.b:m.a,h=44;
      title(given(m.result)+" altogether");box(3,top,164,h);
      field(5,top+2,160,h-4,m.result,i=>i>=known);
      const capGroup="missing-beads";
      small(caption(42,top+h+14,given(known),top+h+.5,"below",capGroup));
      focus(small(caption(126,top+h+14,"Missing beads",top+h+.5,"below",capGroup)));
    }else if((op==="subtract"&&first)||(op==="add"&&direct)){
      const left=op==="subtract"?m.result:m.a,right=m.b,h=43;
      title("How many beads are there altogether?");
      box(3,top,164,h);line(85,top,85,top+h,edge,{"stroke-width":.8});
      field(5,top+2,78,h-4,left);field(87,top+2,78,h-4,right);
      const capGroup="known-parts";
      small(caption(44,top+h+14,op==="subtract"?fmt(left)+" left":given(left),top+h+.5,"below",capGroup));
      small(caption(126,top+h+14,op==="subtract"?fmt(right)+" taken away":given(right),top+h+.5,"below",capGroup));
    }else if(op==="subtract"&&!direct){
      const h=42,w=57,y=top+5;
      caption(31.5,y-12,"Before",y-.5,"above","before-after-top");
      caption(138.5,y-12,"After",y-.5,"above","before-after-top");
      box(3,y,w,h);box(110,y,w,h);
      field(5,y+2,w-4,h-4,m.a);field(112,y+2,w-4,h-4,m.result);
      small(label(85,y+8,"Some beads"));
      small(label(85,y+16,"taken away"));
      arrow(63,y+26,107,y+26,edge,.85);
      small(caption(31.5,y+h+14,given(m.a),y+h+.5,"below","before-after-bottom"));
      small(caption(138.5,y+h+14,given(m.result),y+h+.5,"below","before-after-bottom"));
    }else if(op==="subtract"&&direct){
      title(given(m.a)+" at the start");
      box(3,top,164,44);
      line(85,top,85,top+44,edge,{"stroke-width":.8});
      field(5,top+2,78,40,m.result);
      field(87,top+2,78,40,m.b,()=>false,()=>true);
      focus(small(caption(42,top+58,"Count the beads left",top+44.5,"below","subtraction-remaining")));
      small(caption(126,top+58,fmt(m.b)+" taken away",top+44.5,"below","subtraction-remaining"));
    }else if(op==="divide"&&!first&&!direct&&m.b<=5){
      const count=m.b,size=m.result,h=35,w=158/count;
      title(given(m.a)+" to share");box(3,top,164,h);
      for(let i=0;i<count;i++){
        const x=6+i*w,y=top+3,cx=x+(w-3)/2;
        if(size>1)box(x,y,w-3,h-6,i>0,i===0);
        field(x+1,y+1,w-5,h-8,size);
        arrow(cx,top+h+2,cx,top+h+10,edge,.6);
        person(cx,top+h+13,1.15,i>0);
      }
      const bottom=top+h+25,group="division-count-label";
      small(caption(85,bottom+13,(size===1?"Only 1 bead":given(size))+" for each person",bottom+.5,"below",group));
      focus(small(caption(85,bottom+23,"How many people are needed?",bottom+.5,"below",group)));
    }else{
      const div=op==="divide",count=div?m.b:m.a,size=div?m.result:m.b,unknownCount=first&&!div||!first&&!direct&&div;
      const missingTotal=first&&div||direct&&!div;
      const askEach=(!first&&!direct&&!div)||(direct&&div);
      const cols=div?(count<=5?count:Math.ceil(count/2)):(count<=9?Math.min(3,count):Math.min(11,Math.ceil(Math.sqrt(count*1.7))));
      const rows=Math.ceil(count/cols),cellW=158/cols;
      const iconH=div?12:0,beadH=Math.max(7,Math.min(34,Math.floor(79/rows)-iconH-4)),cellH=beadH+iconH+4,chartH=rows*cellH+4;
      title(missingTotal?(div?"How many beads do you need to share altogether?":"How many beads are there altogether?"):given(count*size)+(div?" to share":" altogether"));
      box(3,top,164,chartH);
      for(let i=0;i<count;i++){
        const x=6+(i%cols)*cellW,y=top+3+Math.floor(i/cols)*cellH,w=cellW-3;
        // A division share is associated with a person. For the unknown number
        // of people, one known share is solid and the other shares are dotted.
        const unknownGroup=div?(first||unknownCount&&i>0):(unknownCount&&i>0);
        const personAbove=div&&(first||direct);
        if(personAbove)person(x+w/2,y,.9,false);
        const by=y+(personAbove?iconH:0);
        box(x,by,w,beadH,unknownGroup,unknownCount&&i===0);
        field(x+1,by+.8,w-2,beadH-1.6,size);
        if(askEach&&i===0)box(x+1,by+1,w-2,beadH-2,true,true);
        if(div&&!personAbove){line(x+w/2,by+beadH,x+w/2,by+beadH+2.3,edge,{"stroke-width":.5});person(x+w/2,by+beadH+2.3,.83,i>0);}
      }
      const bottom=top+chartH;
      if(div&&!first&&!direct){
        const group="division-count-label";
        small(caption(85,bottom+13,(size===1?"Only 1 bead":given(size))+" for each person",bottom+.5,"below",group));
        focus(small(caption(85,bottom+23,"How many people are needed?",bottom+.5,"below",group)));
      }else if(div&&first){
        // The total has a solid frame; each individual share is dotted.
        foot(given(size)+" for each of the "+fmt(count)+" "+(count===1?"person":"people"),bottom);
      }else if(unknownCount){
        foot("How many groups of "+fmt(size)+"?",bottom,true);
      }else if(askEach){
        foot(fmt(count)+" "+(count===1?"group":"groups")+" · How many beads in each?",bottom,true);
      }else{
        foot(fmt(count)+" "+(count===1?"group":"groups")+" of "+fmt(size),bottom);
      }
    }
    return done();
  }
  if(kind==="part-model"){partModel(a,b??-1);return done();}
  if(kind==="equation-groups"){grouped(a,b);return done();}
  if(kind==="estimate-rows"){
    const rows=a,cols=b,p=Math.min(9,145/cols,83/rows),x=(170-cols*p)/2,y=8;
    for(let r=0;r<rows;r++){rect(x-2,y+r*p-1,cols*p+4,p,"none",{rx:p*.35,stroke:accent,"stroke-width":.5});for(let j=0;j<cols;j++)circ(x+(j+.5)*p,y+(r+.42)*p,p*.29,soft,edge,.35);}
    caption(85,y+rows*p+10,`${rows} rows × about ${cols}`,y+rows*p-.75);
    return done();
  }
  if(kind==="estimate-groups"){
    const n=b,cols=Math.min(4,n),rows=Math.ceil(n/cols),w=40,h=28,x0=(170-cols*w)/2;
    for(let i=0;i<n;i++){
      const x=x0+i%cols*w,y=8+Math.floor(i/cols)*40;
      rect(x+2,y,w-4,h,white,{rx:3,stroke:accent,"stroke-width":1,"stroke-dasharray":"2 1"});
      const dotCols=Math.min(10,a),dotRows=Math.ceil(a/dotCols),pitch=Math.min((w-8)/dotCols,(h-6)/dotRows,6);
      for(let j=0;j<a;j++)circ(x+w/2+(j%dotCols-(dotCols-1)/2)*pitch,y+h/2+(Math.floor(j/dotCols)-(dotRows-1)/2)*pitch,pitch*.29,soft,edge,.28);
      const number=label(x+w/2,y+h+7,a);
      number.setAttribute("font-size",6.5);
      if(Math.floor(i/cols)===rows-1)number.setAttribute("data-quiz-caption-anchor","estimate-summary");
    }
    const baseline=8+(rows-1)*40+h+7;
    caption(85,baseline,`About ${n} groups of ${a}`,baseline,"below","estimate-summary");return done();
  }
  if(kind==="change-sequence"){
    const [,start,op1,v1,middle,op2,v2,end]=spec,nums=[start,middle,end],xs=[25,85,145];
    nums.forEach((v,i)=>{rect(xs[i]-22,43,44,27,white,{rx:3,"stroke-width":1.1});rect(xs[i]-21,44,42,7,soft,{stroke:"none"});label(xs[i],60,fmt(v));});
    arrow(48,56,62,56,accent);arrow(108,56,122,56,accent);
    label(55,35,op1+fmt(v1)).setAttribute("font-size",7);label(115,35,op2+fmt(v2)).setAttribute("font-size",7);
    return done();
  }
  if(kind==="decimal-model"){
    const values=[a,c,spec[4]],x0=7,w=47;
    values.forEach((v,i)=>{
      const m=Math.round(Number(v)*100),sz=39,d=sz/10,x=x0+i*55,y=25;
      for(let j=0;j<100;j++)rect(x+j%10*d,y+Math.floor(j/10)*d,d,d,j<m?soft:white,{"stroke-width":.32});
      caption(x+sz/2,y+52,v,y+sz+.16);
      if(i===0)label(x+w+3,48,b);if(i===1)label(x+w+3,48,"=");
    });return done();
  }
  if(kind==="currency-tags"){
    // Stylised money/price tags; never pretend an invented drawing is a real banknote.
    const tag=(x,top,country,name)=>{
      path(`M ${x} ${top} L ${x+59} ${top} L ${x+68} ${top+13} L ${x+59} ${top+26} L ${x} ${top+26} Z`,white,edge,1);
      circ(x+59,top+13,2,soft,edge,.7);path(`M ${x+61} ${top+13} Q ${x+76} ${top+17} ${x+72} ${top-1}`,"none",edge,.8);
      label(x+31,top+11,country).setAttribute("font-size",7);
      label(x+31,top+21,name).setAttribute("font-size",name.length>13?6.2:7.3);
    };
    if(a==="Malaysia"){tag(50,51,a,"Ringgit (RM)");rect(38,8,54,24,white,{rx:2});rect(41,11,48,18,soft,{rx:2});label(65,23,"RM");circ(109,20,10,soft);label(109,23,"sen").setAttribute("font-size",6.6);}
    else {tag(7,51,a,b);tag(89,51,"Malaysia","Ringgit (RM)");rect(59,9,52,24,white,{rx:2});rect(62,12,46,18,soft,{rx:2});circ(85,21,5,white);circ(119,29,5,soft);circ(128,32,5,soft);}
    return done();
  }
  if(kind==="calendar-guide"||(kind==="table"&&a.length===7&&a[0]==="Monday")){
    const day=kind==="calendar-guide"?c:null,rows=b,heads=a,dy=12,w=164/7,x=3,y=17;
    if(kind==="calendar-guide")label(85,10,spec[4]||"Calendar");rect(x,y,164,13+dy*rows.length,white,{rx:2});
    for(let i=0;i<7;i++){
      const col=day!==null&&rows.some(r=>String(r[i])===String(day))&&rows.find(r=>r.some(v=>String(v)===String(day)))?.[i]===String(day);
      rect(x+w*i+.3,y+.3,w-.6,12.4,col?accent:soft,{stroke:"none"});label(x+w*(i+.5),y+8.5,heads[i].slice(0,3)).setAttribute("font-size",7);
      if(i)line(x+w*i,y,x+w*i,y+13+dy*rows.length,edge,{"stroke-width":.45});
      rows.forEach((r,j)=>{if(i===0)line(x,y+13+j*dy,x+164,y+13+j*dy,edge,{"stroke-width":.45});const v=r[i];if(String(v)===String(day))rect(x+w*i+1,y+13+j*dy+1,w-2,dy-2,soft,{rx:2,stroke:accent,"stroke-width":.8});label(x+w*(i+.5),y+21+j*dy,v||"");});
    }
    return done();
  }
  if(kind==="seconds-clock"){
    clockDrawing(85,52,38,12,0,false,true);caption(85,104,"One full turn = 60 seconds",92.55);return done();
  }
  if(kind==="kilometre-path"){
    path("M 9 64 Q 48 60 85 64 T 161 64 L 161 79 Q 122 75 85 79 T 9 79 Z",soft,edge,1);
    for(const [x,name] of [[9,"0 m"],[85,"1,000 m"],[161,"2,000 m"]]){line(x,48,x,80,edge,{"stroke-width":1});label(x,43,name,x===9?"start":x===161?"end":"middle");}
    arrow(15,94,79,94,accent);arrow(91,94,155,94,accent);label(47,106,"1 km");label(123,106,"1 km");return done();
  }
  if(kind==="pyramid-reference"){
    // The hidden back edges and separate square base make the exact solid unambiguous.
    const top=[47,12],front=[47,85],left=[12,62],right=[82,62],back=[47,39];
    const face=(points,fill)=>add("polygon",{points:points.map(p=>p.join(",")).join(" "),fill,stroke:edge,"stroke-width":1.1});
    face([top,left,front],white);face([top,front,right],soft);
    line(left[0],left[1],back[0],back[1],edge,{"stroke-dasharray":"2 2","stroke-width":.7});
    line(back[0],back[1],right[0],right[1],edge,{"stroke-dasharray":"2 2","stroke-width":.7});
    line(top[0],top[1],back[0],back[1],edge,{"stroke-dasharray":"2 2","stroke-width":.6});
    rect(114,39,37,37,soft,{"stroke-width":1.05});caption(132.5,87,"Square base",76.525);
    return done();
  }
  if(kind==="unit-rice"){
    for(const x of [33,111]){
      path(`M ${x-17} 38 Q ${x-26} 65 ${x-19} 84 Q ${x} 92 ${x+19} 84 Q ${x+26} 65 ${x+17} 38 L ${x+12} 26 L ${x-12} 26 Z`,white,edge,1.1);
      rect(x-18,34,36,5,soft,{rx:2});label(x,65,"500 g");
    }
    caption(85,105,"1,000 g = 1 kg",88.55);return done();
  }
  if(kind==="unit-ribbon"){
    path("M 9 29 L 161 29 L 157 37 L 161 45 L 9 45 L 13 37 Z",soft,edge,1);
    for(let j=0;j<=10;j++)line(9+15.2*j,49,9+15.2*j,j%5===0?59:55,edge,{"stroke-width":.6});
    line(9,49,161,49,edge);
    const ribbonSummary="ribbon-summary";
    for(const [x,value,anchor] of [[9,"0 cm","start"],[85,"50 cm","middle"],[161,"100 cm","end"]]){
      label(x,70,value,anchor).setAttribute("data-quiz-caption-anchor",ribbonSummary);
    }
    caption(85,88,"1 metre",70,"below",ribbonSummary);return done();
  }
  if(kind==="shape-reference"){
    const s=a,n={triangle:3,rectangle:4,pentagon:5,hexagon:6,square:4}[s];
    const regular=(cx,cy,r,n,angle)=>Array.from({length:n},(_,i)=>[cx+r*Math.cos(angle+i*2*Math.PI/n),cy+r*Math.sin(angle+i*2*Math.PI/n)]);
    for(let i=0;i<2;i++){
      const cx=42+i*83,cy=43,r=i?26:23;
      if(s==="circle"){circ(cx,cy,r,soft,edge,1.1);circ(cx,cy,r-3,white,edge,.5);continue;}
      const corners=s==="rectangle"?[[cx-29,cy-18],[cx+29,cy-18],[cx+29,cy+18],[cx-29,cy+18]]:regular(cx,cy,r,n,-Math.PI/2+(s==="square"&&i===0?Math.PI/4:0)+(i&&s!=="square"?.35:0));
      add("polygon",{points:corners.map(p=>p.join(",")).join(" "),fill:soft,stroke:edge,"stroke-width":1.1});
      corners.forEach(([x,y])=>circ(x,y,1.8,accent,edge,.45));
    }
    caption(85,86,s==="circle"?"One curved edge":`${n} sides · ${n} corners`,s==="circle"?69.55:71.1);return done();
  }
  if(kind==="place"){
    const five=!b&&a.some(v=>String(v).replace(/,/g,"").length===5),heads=b?["Ringgit","Tenths","Hundredths","Amount"]:five?["Ten thousands","Thousands","Hundreds","Tens","Ones"]:["Thousands","Hundreds","Tens","Ones"];
    const values=a.map(v=>{const s=String(v);return heads.map((_,i)=>b?(i===0?s.split(".")[0]:i===3?s:s.split(".")[1]?.[i-1]||"0"):s.replace(/,/g,"").padStart(five?5:4,"0")[i]);});
    const highlight=values.length>1?heads.findIndex((_,i)=>new Set(values.map(r=>r[i])).size>1):-1;
    const bottom=paperCards(values,heads,highlight);
    if(values.length===1&&!b&&!five){
      // Labelled base-ten blocks connect abstract digits to actual place values.
      const counts=values[0].map(Number);
      counts.forEach((n,i)=>{
        const x=9+i*41,y=bottom+7,step=10;
        for(let j=0;j<n;j++){
          const u=x+j%3*step,v=y+Math.floor(j/3)*11;
          if(i===0){rect(u,v+3,6,6,soft,{"stroke-width":.45});path(`M ${u} ${v+3} L ${u+3} ${v} L ${u+9} ${v} L ${u+6} ${v+3} Z`,white,edge,.4);path(`M ${u+6} ${v+3} L ${u+9} ${v} L ${u+9} ${v+6} L ${u+6} ${v+9} Z`,soft,edge,.4);}
          else if(i===1){rect(u,v,7,7,soft,{"stroke-width":.45});for(let z=1;z<10;z++){line(u+z*.7,v,u+z*.7,v+7,edge,{"stroke-width":.10});line(u,v+z*.7,u+7,v+z*.7,edge,{"stroke-width":.10});}}
          else if(i===2){rect(u+2,v,2.7,9,soft,{"stroke-width":.4});for(let z=1;z<10;z++)line(u+2,v+z*.9,u+4.7,v+z*.9,edge,{"stroke-width":.12});}
          else rect(u+2,v+2,4,4,soft,{"stroke-width":.5});
        }
      });
    }
    return done();
  }
  if(kind==="steps"){
    const values=a,cols=Math.min(values.length,values.some(x=>String(x).length>11)?2:3),w=158/cols,h=23,x0=6,y0=13;
    values.forEach((v,i)=>{const col=i%cols,r=Math.floor(i/cols),x=x0+col*w,y=y0+r*35;rect(x,y,w-7,h,white,{rx:2.5});rect(x+1,y+1,w-9,4,soft,{stroke:"none"});const t=label(x+(w-7)/2,y+15,String(v));if(String(v).length>8)t.setAttribute("font-size",6.4);if(col<cols-1&&i<values.length-1)arrow(x+w-6,y+h/2,x+w-1,y+h/2,accent,.8);});
    return done();
  }
  if(kind==="groups"){const count=a,size=b,cols=Math.min(3,count),w=49,h=19,x0=(170-cols*w)/2;for(let i=0;i<count;i++){const x=x0+i%cols*w,y=6+Math.floor(i/cols)*26;tray(x+2,y,w-4,h,size,c&&i<c);label(x+w/2,y+h+6,c&&i<c?"Used "+size:size).setAttribute("font-size",6);}return done();}
  if(kind==="table"){paperCards(b,a);return done();}
  if(kind==="base-ten-blocks"){
    const names=["Thousands","Hundreds","Tens","Ones"];
    a.forEach((p,i)=>{
      const x0=6+i*40;
      if(p.count)caption(x0+17,12,names[i],24,"above");else label(x0+17,12,names[i]);
      for(let j=0;j<p.count;j++){
        const x=x0+(j%3)*12,y=24+Math.floor(j/3)*17;
        if(p.unit===1000){
          add("polygon",{points:`${x},${y+3} ${x+7},${y+3} ${x+7},${y+10} ${x},${y+10}`,fill:tint,stroke:edge,"stroke-width":.5});
          add("polygon",{points:`${x},${y+3} ${x+3},${y} ${x+10},${y} ${x+7},${y+3}`,fill:"var(--paper)",stroke:edge,"stroke-width":.5});
          add("polygon",{points:`${x+7},${y+3} ${x+10},${y} ${x+10},${y+7} ${x+7},${y+10}`,fill:tint,stroke:edge,"stroke-width":.5});
        }else if(p.unit===100){
          rect(x,y,9,9,tint,{"stroke-width":.5});for(let z=1;z<10;z++){line(x+z*.9,y,x+z*.9,y+9,accent,{"stroke-width":.15});line(x,y+z*.9,x+9,y+z*.9,accent,{"stroke-width":.15});}
        }else if(p.unit===10){
          rect(x+3,y,3,13,tint,{"stroke-width":.5});for(let z=1;z<10;z++)line(x+3,y+z*1.3,x+6,y+z*1.3,accent,{"stroke-width":.2});
        }else rect(x+3,y+4,5,5,tint,{"stroke-width":.6});
      }
    });
  }else if(kind==="parity-pairs"){
    svg.setAttribute("aria-label","Even: four circles in two pairs. Odd: five circles in two pairs and one circle left over.");
    [false,true].forEach((odd,i)=>{
      const x=4+i*85;
      label(x+38,13,odd?"Odd: 5":"Even: 4");
      for(let pair=0;pair<2;pair++){
        const left=x+5+pair*34;
        rect(left,22,30,18,"none",{rx:8});
        [8,22].forEach(offset=>add("circle",{cx:left+offset,cy:31,r:4,fill:tint,stroke:edge,"stroke-width":.5}));
      }
      if(odd)add("circle",{cx:x+38,cy:51,r:4,fill:tint,stroke:edge,"stroke-width":.5});
      caption(x+38,65,odd?"One left over":"None left over",55.25,"below","parity-summary");
    });
  }else if(kind==="estimate-counters"||kind==="estimate-guide"){
    const target=a.target,ref=a.reference,groups=ref?[ref,target]:[target];
    const cols=groups.reduce((n,g)=>n+g.columns,0);
    const gap=ref?12:0,pitch=Math.min(7,(154-gap)/cols,89/Math.max(...groups.map(g=>g.rows)));
    let x=(170-(cols*pitch+gap))/2;
    let targetBottom=0;
    groups.forEach((g,i)=>{
      const targetGroup=kind==="estimate-guide"&&i===groups.length-1;
      if(targetGroup){
        const regions=b.kind==="groups"?b.regions:Array.from({length:g.rows},(_,r)=>[0,r,g.columns,1,b.perRow]);
        regions.forEach(([col,r,w,h,count])=>{
          const xx=x+col*pitch,yy=10+r*pitch;
          rect(xx+.25,yy+.25,w*pitch-.5,h*pitch-.5,"none",{rx:1,stroke:accent,"stroke-width":.8,"stroke-dasharray":"2 1"});
          if(b.kind==="groups"&&regions.length===2&&regions[0][0]===regions[1][0]&&regions[0][2]===regions[1][2]){
            label(xx+w*pitch+4,yy+h*pitch/2+2.5,count,"start").setAttribute("font-size",7);
          }
        });
        targetBottom=10+g.rows*pitch+.5;
      }
      g.cells.forEach(cell=>{const cx=x+(cell%g.columns+.5)*pitch,cy=10+(Math.floor(cell/g.columns)+.5)*pitch;add("circle",{cx,cy,r:pitch*.33,fill:tint,stroke:edge,"stroke-width":.4});});
      if(ref&&i===0){
        const lastRow=Math.max(...g.cells.map(cell=>Math.floor(cell/g.columns)));
        const bottom=10+(lastRow+.5)*pitch+pitch*.33+.2;
        const refLabel=caption(x+g.columns*pitch/2,15+g.rows*pitch,ref.label,bottom);
        if(kind==="estimate-guide")refLabel.setAttribute("data-quiz-caption-anchor","estimate-guide-summary");
      }
      x+=g.columns*pitch+gap;
    });
    if(kind==="estimate-guide"){
      const value=b.kind==="groups"?"About "+b.regions.length+" groups of "+b.ref:target.rows+" rows × about "+b.perRow;
      caption(85,targetBottom+13,value,targetBottom,"below","estimate-guide-summary");
    }
  }else if(kind==="clock-face"){
    clockDrawing(85,56,45,a,b);
  }else if(kind==="grid-shaded"){
    const side=60,d=side/10,x=55,y=8;
    for(let j=0;j<100;j++)rect(x+j%10*d,y+Math.floor(j/10)*d,d,d,j<a?tint:"var(--paper)",{"stroke-width":.35});
    if(showGuides)caption(x+side/2,y+side+12,"10 × 10",y+side+.4);
  }else if(kind==="measure-scale"){
    const unit=a,step=b,level=c,max=spec[4];
    if(unit==="mL")jugDrawing(step,level,max);
    else rulerDrawing(step,level,max,unit);
  }else if(kind==="solid"||kind==="solid-guide"){
    const poly=(points,fill=tint)=>add("polygon",{points,fill,stroke:edge,"stroke-width":1.2,"stroke-linejoin":"round"});
    if(a==="cube"||a==="cuboid"){
      const w=a==="cube"?48:85,h=48,x=85-w/2-10,y=38,k=18;
      poly(`${x},${y} ${x+w},${y} ${x+w},${y+h} ${x},${y+h}`);
      poly(`${x},${y} ${x+k},${y-k} ${x+w+k},${y-k} ${x+w},${y}`,"var(--paper)");
      poly(`${x+w},${y} ${x+w+k},${y-k} ${x+w+k},${y+h-k} ${x+w},${y+h}`);
    }else if(a==="triangular-prism"){
      poly("62,26 98,11 138,69 102,84","var(--paper)");poly("22,84 62,26 102,84");poly("102,84 138,69 98,11 62,26",tint);line(22,84,58,69,accent,{"stroke-dasharray":"3 2"});line(58,69,98,11,accent,{"stroke-dasharray":"3 2"});
    }else if(a==="cylinder"){
      add("path",{d:"M 53 30 L 53 79 A 32 11 0 0 0 117 79 L 117 30 Z",fill:tint,stroke:edge,"stroke-width":1.2});
      add("ellipse",{cx:85,cy:30,rx:32,ry:11,fill:"var(--paper)",stroke:edge});
    }else if(a==="cone"){
      add("path",{d:"M 85 14 L 48 78 A 37 11 0 0 0 122 78 Z",fill:tint,stroke:edge,"stroke-width":1.2});
      add("path",{d:"M 48 78 A 37 11 0 0 1 122 78",fill:"none",stroke:edge,"stroke-dasharray":"3 2"});
    }else if(a==="sphere"){
      add("circle",{cx:85,cy:56,r:40,fill:tint,stroke:edge,"stroke-width":1.2});
      add("ellipse",{cx:85,cy:56,rx:40,ry:13,fill:"none",stroke:edge});
    }else if(a==="square-pyramid"){
      poly("85,15 43,78 85,97");poly("85,15 85,97 127,78","var(--paper)");line(43,78,85,61,accent,{"stroke-dasharray":"3 2"});line(85,61,127,78,accent,{"stroke-dasharray":"3 2"});
    }
    if(kind==="solid-guide"){
      if(a==="cube"||a==="cuboid"){
        const w=a==="cube"?48:85,h=48,x=85-w/2-10,y=38,k=18;
        rect(x+k,y-k,w,h,"none",{stroke:accent,"stroke-width":1.6,"stroke-dasharray":"3 2"});
        rect(x,y,w,h,"none",{stroke:accent,"stroke-width":1.8});
        caption(85,99,"Two matching flat ends",87);
      }else if(a==="triangular-prism"){
        path("M 58 69 L 98 11 L 138 69 Z","none",accent,1.6,{"stroke-dasharray":"3 2"});
        path("M 22 84 L 62 26 L 102 84 Z","none",accent,1.8);
        caption(85,98,"Two matching triangles",85);
      }else if(a==="cylinder"){
        add("ellipse",{cx:85,cy:30,rx:32,ry:11,fill:"none",stroke:accent,"stroke-width":1.7});
        path("M 53 79 A 32 11 0 0 0 117 79","none",accent,1.7);
        path("M 53 79 A 32 11 0 0 1 117 79","none",accent,1.2,{"stroke-dasharray":"3 2"});
        caption(85,105,"Two circular ends",91);
      }else if(a==="cone"||a==="square-pyramid"){
        circ(85,a==="cone"?14:15,3,"none",accent,1.4);
        caption(85,110,"One pointed top",a==="cone"?90:98);
      }else if(a==="sphere"){
        add("ellipse",{cx:85,cy:56,rx:40,ry:13,fill:"none",stroke:accent,"stroke-width":1.5});
        caption(85,110,"One curved surface",97);
      }
    }
  }else if(kind==="polygon"||kind==="polygon-guide"||kind==="symmetry-shape"||kind==="symmetry-guide"){
    const cx=85,cy=52,r=35;
    const regularPoints=n=>Array.from({length:n},(_,i)=>{const t=-Math.PI/2+(n===4?Math.PI/4:0)+i*2*Math.PI/n;return [cx+r*Math.cos(t),cy+r*Math.sin(t)];});
    let pts,axes=0;
    if(kind==="polygon"||kind==="polygon-guide"){pts=regularPoints(a);if(!b){pts[0]=[cx+(pts[0][0]-cx)*.57+9,cy+(pts[0][1]-cy)*.7];}}
    else if(a==="rectangle"){pts=[[43,29],[127,29],[127,75],[43,75]];axes=2;}
    else if(a==="isosceles-triangle"){pts=[[85,11],[53,80],[117,80]];axes=1;}
    else if(a==="scalene-triangle"){pts=[[68,16],[40,80],[129,73]];}
    else if(a==="irregular-quadrilateral"){pts=[[47,16],[114,23],[129,77],[40,86]];}
    else{const n={"square":4,"equilateral-triangle":3,"regular-pentagon":5,"regular-hexagon":6,"regular-heptagon":7,"regular-octagon":8}[a];pts=regularPoints(n);axes=n;}
    if(kind==="symmetry-shape"&&b&&a==="square"){
      for(let i=0;i<4;i++){
        const x=4+41*i,y=31,l=34;
        rect(x,y,l,l,white,{"stroke-width":1});
        const p=i===0?[[x,y],[x+l/2,y],[x+l/2,y+l],[x,y+l]]:i===1?[[x,y],[x+l,y],[x+l,y+l/2],[x,y+l/2]]:i===2?[[x,y],[x+l,y],[x+l,y+l]]:[[x,y],[x+l,y],[x,y+l]];
        add("polygon",{points:p.map(v=>v.join(",")).join(" "),fill:soft,stroke:"none"});
        rect(x,y,l,l,"none",{"stroke-width":1});
        const axes=[[x+l/2,y,x+l/2,y+l],[x,y+l/2,x+l,y+l/2],[x,y,x+l,y+l],[x+l,y,x,y+l]];
        line(...axes[i],accent,{"stroke-width":1.6,"stroke-dasharray":"2 1"});
      }
      caption(85,82,"4 matching folds",65.5);
      return done();
    }
    add("polygon",{points:pts.map(p=>p.join(",")).join(" "),fill:tint,stroke:edge,"stroke-width":1.2});
    if(kind==="polygon-guide"){
      const sides=pts.map(([x,y],i)=>{const [xx,yy]=pts[(i+1)%pts.length];return {x,y,xx,yy,length:Math.hypot(xx-x,yy-y)};});
      if(b){
        sides.forEach(({x,y,xx,yy,length})=>{const mx=(x+xx)/2,my=(y+yy)/2,nx=-(yy-y)/length*3,ny=(xx-x)/length*3;line(mx-nx,my-ny,mx+nx,my+ny,accent,{"stroke-width":1.5});});
      }else{
        const lengths=sides.map(v=>v.length),indices=[lengths.indexOf(Math.min(...lengths)),lengths.indexOf(Math.max(...lengths))];
        indices.forEach((i,j)=>{const {x,y,xx,yy,length}=sides[i];line(x,y,xx,yy,accent,{"stroke-width":1.8,"stroke-dasharray":j?"3 1":"none"});});
      }
      caption(85,105,b?"Equal sides and angles":"Different side lengths",Math.max(...pts.map(v=>v[1]))+1);
    }
    if(kind==="symmetry-guide"){
      const midpoint=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];
      const from=pts.length===3?pts[0]:midpoint(pts[0],pts[1]),to=pts.length===3?midpoint(pts[1],pts[2]):midpoint(pts[2],pts[3]);
      line(...from,...to,accent,{"stroke-width":1.6,"stroke-dasharray":"3 2"});
      caption(85,108,"The halves do not match",Math.max(...pts.map(v=>v[1]))+1);
    }
    if(kind==="symmetry-shape"&&b){
      if(a==="rectangle"){line(cx,23,cx,81,edge,{"stroke-dasharray":"3 2"});line(37,cy,133,cy,edge,{"stroke-dasharray":"3 2"});}
      else if(a==="isosceles-triangle")line(cx,7,cx,85,edge,{"stroke-dasharray":"3 2"});
      else for(let i=0;i<axes;i++){const t=-Math.PI/2+(a==="square"?Math.PI/4:0)+i*Math.PI/axes;line(cx+r*1.15*Math.cos(t),cy+r*1.15*Math.sin(t),cx-r*1.15*Math.cos(t),cy-r*1.15*Math.sin(t),edge,{"stroke-dasharray":"3 2","stroke-width":.7});}
    }
  }else if(kind==="labelled-points"||kind==="direction-guide"){
    const mx=5,my=5,s=15,ox=29,oy=95;
    for(let i=0;i<=mx;i++){line(ox+i*s,oy,ox+i*s,oy-my*s,edge);label(ox+i*s,oy+11,i);}
    for(let i=1;i<=my;i++){line(ox,oy-i*s,ox+mx*s,oy-i*s,edge);label(ox-6,oy-i*s+3,i,"end");}
    line(ox,oy,ox+mx*s+4,oy,edge);line(ox,oy,ox,oy-my*s-4,edge);
    if(kind==="direction-guide"){
      const [from,to]=a,dx=to[0]-from[0],dy=to[1]-from[1],distance=Math.hypot(dx,dy);arrow(ox+from[0]*s+3.3*dx/distance,oy-from[1]*s-3.3*dy/distance,ox+to[0]*s-3.3*dx/distance,oy-to[1]*s+3.3*dy/distance,accent,1.3);
    }
    a.forEach(([x,y,name])=>{const px=ox+x*s,py=oy-y*s;add("circle",{cx:px,cy:py,r:3,fill:tint,stroke:edge});label(px+7,py-5,name);});
  }else if(kind==="pictograph"||kind==="pictograph-guide"){
    a.forEach((name,i)=>{const y=13+i*20,focus=kind==="pictograph-guide"&&i===spec[4];if(focus)rect(59,y-7,12*b[i],14,"none",{rx:2,stroke:accent,"stroke-width":.85});const title=label(55,y+3,name,"end");if(focus)emphasis(title);for(let j=0;j<b[i];j++)add("circle",{cx:65+j*12,cy:y,r:4,fill:tint,stroke:edge});});add("circle",{cx:57,cy:82,r:4,fill:tint,stroke:edge});label(66,85,"= "+c,"start");
  }else if(kind==="pie"||kind==="pie-guide"){
    const palette=["var(--design-group-1,var(--subject-colour,var(--marker)))","var(--design-group-2)","var(--design-group-3)","var(--design-group-4)"],total=b.reduce((n,v)=>n+v,0),cx=49,cy=49,r=36;let start=-Math.PI/2;
    const namedColours={Red:"var(--design-pink)",Blue:"var(--design-purple)",Green:"var(--design-green)",Yellow:"var(--design-yellow)"};
    const useNamedColours=(showGuides||kind==="pie-guide")&&a.every(name=>Object.hasOwn(namedColours,name));
    let selectedPath=null;
    a.forEach((name,i)=>{const end=start+b[i]/total*2*Math.PI;const x=cx+r*Math.cos(start),y=cy+r*Math.sin(start),ex=cx+r*Math.cos(end),ey=cy+r*Math.sin(end),fill=useNamedColours?namedColours[name]:palette[i];add("path",{d:`M ${cx} ${cy} L ${x} ${y} A ${r} ${r} 0 ${end-start>Math.PI?1:0} 1 ${ex} ${ey} Z`,fill,stroke:edge,"stroke-width":.7});rect(96,26+i*17,8,8,fill);const legend=label(108,33+i*17,name,"start");if(kind==="pie-guide"&&i===c){emphasis(legend);selectedPath="M "+cx+" "+cy+" L "+x+" "+y+" A "+r+" "+r+" 0 "+(end-start>Math.PI?1:0)+" 1 "+ex+" "+ey+" Z";}start=end;});
    if(selectedPath)path(selectedPath,"none",accent,2);
  }else if(kind==="bar-plot"||kind==="bar-guide"){
    const max=Math.max(...b),x0=58,span=100,y0=18,step=19;
    for(let j=0;j<=max;j++){const x=x0+j/max*span;line(x,9,x,y0+(a.length-1)*step+11,edge);label(x,y0+a.length*step+3,j);}
    a.forEach((name,i)=>{const y=y0+i*step,focus=kind==="bar-guide"?i===c:!questionSide&&name==="Music";const title=label(x0-6,y+3,name,"end");if(kind==="bar-guide"&&focus)emphasis(title);rect(x0,y-5,b[i]/max*span,10,focus?accent:tint);});
    line(x0,9,x0,y0+(a.length-1)*step+11,edge);
    if(kind==="bar-guide"||(!questionSide&&a.includes("Music"))){const i=kind==="bar-guide"?c:a.indexOf("Music"),x=x0+b[i]/max*span;line(x,y0+i*step+5,x,y0+(a.length-1)*step+11,accent,{"stroke-dasharray":"2 2","stroke-width":1.3});}
  }else
  if(kind==="bars"){
    const max=Math.max(...b,1), h=Math.min(17,88/a.length);
    a.forEach((v,i)=>{const y=8+i*(h+9);label(48,y+h*.72,v,"end");rect(54,y,b[i]/max*83,h);label(58+b[i]/max*83,y+h*.72,b[i],"start");});
  } else if(kind==="parts"){
    const total=a.reduce((sum,v)=>sum+v,0);let x=8;
    a.forEach((v,i)=>{const w=154*v/total;rect(x,40,w,23,i%2?tint:"var(--design-card,var(--paper))");label(x+w/2,54,v);x+=w;});
    caption(85,25,c,39.6,"above");b.forEach((v,i)=>caption(85,78+i*13,v,63.4,"below","parts-caption"));
  } else if(kind==="fraction"){
    const n=a.length,w=154/n;
    a.forEach(([num,den,name],i)=>{const x=8+i*w;const r=Math.min(25,w*.40),cx=x+w/2,cy=46;
      if(den<=10){add("circle",{cx,cy,r,fill:"var(--paper)",stroke:edge});if(num===den){add("circle",{cx,cy,r,fill:tint,stroke:edge});}else if(num>0){const t=2*Math.PI*num/den-Math.PI/2;add("path",{d:"M "+cx+" "+cy+" L "+cx+" "+(cy-r)+" A "+r+" "+r+" 0 "+(num/den>.5?1:0)+" 1 "+(cx+r*Math.cos(t))+" "+(cy+r*Math.sin(t))+" Z",fill:tint,stroke:edge});}for(let j=0;j<den;j++){const t=2*Math.PI*j/den-Math.PI/2;line(cx,cy,cx+r*Math.cos(t),cy+r*Math.sin(t),edge,showGuides?{"stroke-width":.8}:{});}if(b==="pizza"&&!questionSide){
        add("circle",{cx,cy,r:r+2,fill:"none",stroke:edge,"stroke-width":1.1});
        for(let j=0;j<den;j++){const t=2*Math.PI*(j+.5)/den-Math.PI/2;circ(cx+r*.56*Math.cos(t),cy+r*.56*Math.sin(t),Math.min(1.7,r*.11),j<num?accent:white,edge,.45);}
      }}
      else {const side=Math.min(29,w*.76),d=side/10;for(let j=0;j<100;j++)rect(cx-side/2+j%10*d,cy-side/2+Math.floor(j/10)*d,d,d,j<num?tint:"var(--paper)",{"stroke-width":.25});}
      const bottom=den<=10?cy+r+(b==="pizza"&&!questionSide?2.55:.5):cy+Math.min(29,w*.76)/2+.125;
      caption(cx,82,name,bottom,"below","fraction-"+i);
      if(den<=10&&String(name).replace(/\s/g,"")!==num+"/"+den)caption(cx,95,num+" / "+den,bottom,"below","fraction-"+i);
    });
  } else if(kind==="line"){
    const min=a[0],max=a[a.length-1];line(12,55,158,55);a.forEach((v,i)=>{const x=12+(v-min)/(max-min)*146;line(x,49,x,61);label(x,i%2?39:76,b[i]);if(i===1)add("circle",{cx:x,cy:55,r:3,fill:tint,stroke:edge});});
  } else if(kind==="clock"){
    const w=164/a.length,r=Math.min(25,w*.38);
    a.forEach(([h,m,name],i)=>{const cx=3+w*(i+.5),cy=45;clockDrawing(cx,cy,r,h,m,true);caption(cx,cy+r+13,name,cy+r+2);});
  } else if(kind==="ruler"){
    rulerDrawing(1,a,a,"cm");
  } else if(kind==="points"){
    const mx=Math.max(5,...a.map(p=>p[0])),my=Math.max(5,...a.map(p=>p[1])),s=Math.min(18,115/mx,85/my),ox=24,oy=100;
    for(let i=0;i<=mx;i++){line(ox+i*s,oy,ox+i*s,oy-my*s,edge);label(ox+i*s,oy+11,i);}
    for(let i=0;i<=my;i++){line(ox,oy-i*s,ox+mx*s,oy-i*s,edge);if(i)label(ox-6,oy-i*s+3,i,"end");}
    line(ox,oy,ox+mx*s+4,oy,edge);line(ox,oy,ox,oy-my*s-4,edge);
    a.forEach(([x,y])=>{const px=ox+x*s,py=oy-y*s;if(b){arrow(ox,oy,px,oy,accent,1.8);arrow(px,oy,px,py,accent,1.8);}add("circle",{cx:px,cy:py,r:3,fill:tint,stroke:edge});});
    label(ox+mx*s+8,oy+3,"x");label(ox,oy-my*s-7,"y");
  } else return null;
  row.append(svg);return row;
}
// One tipsheet for every question style; only the left-hand quiz form varies.
function createSharedTipsheet(titleText = "") {
  const tip = document.createElement("section");
  tip.className = "quiz-tip-sheet math-quiz-frame";
  const tipBody = document.createElement("div");
  tipBody.className = "wallet-scroll math-quiz-scroll";
  const tipContent = document.createElement("div");
  tipContent.className = "quiz-tip-content";
  tipBody.append(tipContent);
  // One Word-like text box: preserve deliberate line breaks, allow natural wrapping,
  // and leave ordinary text unwrapped by individual sentence elements.
  const prose = document.createElement("div");
  prose.className = "quiz-tip-prose";
  const workSample = document.createElement("strong");
  workSample.className = "quiz-tip-work-sample";
  function appendTipText(target, text, separator = "\n") {
    const value = String(text ?? "").trim();
    if (!value) return;
    if (target.childNodes.length) target.append(document.createTextNode(separator));
    const fragment = document.createDocumentFragment();
    if(target===prose){
      // Inline author-selected emphasis only. Keep quotation marks for real dialogue,
      // and apply the existing word hints to both normal and bold text.
      for(const part of value.split(/(\*\*[^*\n]+\*\*)/g)){
        if(!part)continue;
        if(/^\*\*[^*\n]+\*\*$/.test(part)){
          const strong=document.createElement("strong");
          addEnglishWordHints(strong,part.slice(2,-2));
          fragment.append(strong);
        }else{
          const plain=document.createDocumentFragment();
          addEnglishWordHints(plain,part);
          fragment.append(plain);
        }
      }
    }else addEnglishWordHints(fragment, value);
    target.append(fragment);
  }
  function appendProse(text, separator = "\n\n") {
    appendTipText(prose, text, separator);
  }
  function appendVisual(visual) {
    tipContent.append(visual);
  }
  tip.setAttribute("aria-label", "Tip sheet");
  tip.setAttribute("aria-hidden", "true");
  tip.setAttribute("aria-live", "polite");
  const heading = document.createElement("h4");
  const title = document.createElement("span");
  title.className = "marker font-secondary-underline";
  title.textContent = titleText;
  heading.append(title);
  const tipScroll = createScrollControls(tipBody);
  tip.append(heading, tipBody, tipScroll.footer);
  function resetContent() {
    tipContent.replaceChildren();
    workSample.replaceChildren();
    prose.replaceChildren();
  }
  function workedExample(text) {
    appendTipText(workSample, text);
  }
  function finishContent() {
    if (workSample.childNodes.length) tipContent.prepend(workSample);
    if (prose.childNodes.length) tipContent.append(prose);
  }
  return {tip, title, tipBody, tipScroll, appendProse, appendVisual, workedExample, resetContent, finishContent};
}
function createQuizQuestionForm(question, prompt, answers, pictures = []) {
  const form = document.createElement("div");
  form.className = "math-quiz quiz-question-form";
  form.dataset.subjectGroup = String(subjectGroup(activeQuiz?.subject || navigationSubject));
  const {tip, title, tipScroll, appendProse, appendVisual, workedExample, finishContent} = createSharedTipsheet();
  const placeValue = /^Which number has \d+ thousands, \d+ hundreds and \d+ ones\?$/.test(question.prompt)
    && /^\d,\d{3}$/.test(question.answer);
  const additionExample = question.type === "typing" && question.prompt === "What is 300 more than 2,400?" && question.answer === "2700";
  const numberOrderExample = question.type === "sort" && question.prompt === "Put the numbers in order from smallest to biggest."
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
  title.textContent = revision?.title || (placeValue ? "Place Value" : additionExample ? "Addition" : numberOrderExample ? "Number Order" : shapeFacts ? shapeFacts.title : question.topic);
  let explanation = question.explanation;
  if (revision?.concept) appendProse(revision.concept);
  if (placeValue) {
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
    if (!revision?.concept) appendProse("Each digit has a value depending on its position.");
    if(!revision?.visual)appendVisual(table);
    const equation = digits.map((digit, i) => (Number(digit) * 10 ** (3 - i)).toLocaleString("en-GB")).join(" + ") + " = " + question.answer;
    if (revision?.concept) {
      workedExample(equation);
    } else explanation = equation;
  }
  if (additionExample && question.topic === "Numbers") {
    workedExample("2,400 + 300 = 2,700");
  } else if (additionExample) {
    const calculation = document.createElement("strong");
    calculation.className = "quiz-tip-calculation";
    for (const value of ["2,400", "+", "300", "=", "2,700"]) {
      const part = value === "2,700" ? document.createElement("strong") : textPart(value);
      if(value==="2,700")part.textContent = value;
      calculation.append(part);
    }
    if (!revision?.concept) appendProse("Adding 300 means increasing the number by three hundreds.");
    appendVisual(calculation);
    if (!revision?.concept) explanation = "The thousands, tens and ones remain unchanged.";
  }
  if (numberOrderExample && question.topic === "Numbers") {
    workedExample(question.answer.join(" < "));
  } else if (numberOrderExample) {
    const sequence = document.createElement("strong");
    sequence.className = "quiz-tip-sequence";
    question.answer.forEach((value, index) => {
      if (index) sequence.append(textPart("<"));
      sequence.append(textPart(value));
    });
    if (!revision?.concept) appendProse("Compare the digits from left to right, starting with the thousands.");
    appendVisual(sequence);
    if (!revision?.concept) explanation = "When the thousands are the same, compare the hundreds, then the tens and ones.";
  }
  if (shapeFacts && !revision?.visual) {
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
    if (!revision?.concept) appendProse(shapeFacts.concept);
    appendVisual(row);
    if (!revision?.concept && revisionShape === "triangle") explanation = question.type === "image-choice" ? "Look at the number of sides, not the size or direction of the shape." : "It is still a triangle even if we turn it around or change its size.";
  }
  const visual = quizTipVisual(revision?.visual, question.id.startsWith("PM3-EX-FR-"));
  if (visual) appendVisual(visual);
  if (revision?.example && !quizTipIsAnswerOnly(question, revision.example)) workedExample(revision.example);
  appendProse(explanation);
  if (question.type === "written-answer" && question.exampleAnswer) {
    appendProse("Example answer: " + question.exampleAnswer, "\n");
  }
  finishContent();
  const questionFrame = document.createElement("div");
  questionFrame.className = "math-quiz-frame";
  const questionBody = document.createElement("div");
  questionBody.className = "wallet-scroll math-quiz-scroll";
  if (pictures.length) {
    const questionPanel = document.createElement("div");
    questionPanel.className = "quiz-question-panel";
    questionPanel.append(...pictures);
    questionBody.append(questionPanel);
  }
  if (["multiple-choice", "written-answer"].includes(question.type)) {
    const submit = document.createElement("button");
    submit.type = "button";
    submit.className = "quiz-question-submit";
    submit.disabled = true;
    submit.setAttribute("data-rest-text-pill", "");
    const highlight = document.createElement("span");
    highlight.className = "shared-focus-text";
    const label = document.createElement("span");
    label.className = "shared-label-text";
    label.textContent = "Submit";
    highlight.append(label);
    submit.append(highlight);
    submit.addEventListener("click", () => {
      if (submit.disabled || !pm3CanAnswer()) return;
      if (question.type === "multiple-choice") checkMultipleChoice(question);
      else answers.checkAnswer();
    });
    // Submit remains below the answer options, without a separate introduction.
    const answerPanel = document.createElement("div");
    answerPanel.className = "quiz-question-panel";
    answerPanel.append(answers, submit);
    questionBody.append(answerPanel);
  } else questionBody.append(answers);
  const questionScroll = createScrollControls(questionBody);
  questionFrame.append(prompt, questionBody, questionScroll.footer);
  form.append(questionFrame, tip);
  equationScrollCleanup = () => {
    questionScroll.disconnect();
    tipScroll.disconnect();
  };
  return form;
}

// Fit each quiz/tipsheet diagram to its painted bounds while preserving its Normal-linked scale.
function fitQuizTipDiagrams(card) {
  // Fit the standalone picture box to its existing painted image, not the
  // image to a new box. Keep the box left-aligned and its picture centred.
  // Image-choice and matching SVGs deliberately retain their equal-sized boxes.
  for (const svg of card.querySelectorAll(".quiz-question-panel > .math-basics-picture > svg")) {
    const {width, height} = svg.viewBox.baseVal;
    const style = getComputedStyle(svg);
    const scale = Math.min(parseFloat(style.width) / width, parseFloat(style.height) / height);
    if (!(scale > 0)) continue;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const part of svg.querySelectorAll("path,rect,circle,ellipse,line,polyline,polygon,text")) {
      const box = part.getBBox();
      const paint = getComputedStyle(part);
      const stroke = paint.stroke === "none" ? 0 : (parseFloat(paint.strokeWidth) || 0) / 2;
      left = Math.min(left, box.x - stroke);
      top = Math.min(top, box.y - stroke);
      right = Math.max(right, box.x + box.width + stroke);
      bottom = Math.max(bottom, box.y + box.height + stroke);
    }
    const viewWidth = right - left, viewHeight = bottom - top;
    if (Number.isFinite(viewWidth) && viewWidth > 0 && Number.isFinite(viewHeight) && viewHeight > 0) {
      svg.setAttribute("viewBox", [left, top, viewWidth, viewHeight].join(" "));
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      svg.parentElement.style.setProperty("--quiz-question-picture-width", (viewWidth * scale) + "px");
      svg.parentElement.style.setProperty("--quiz-question-picture-height", "auto");
    }
  }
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
      const captionGap = parseFloat(getComputedStyle(svg).getPropertyValue("--compact-gap"));
      if (captionGap >= 0) {
        const groups = new Map();
        for (const node of svg.querySelectorAll("[data-quiz-caption-group]")) {
          const key = node.getAttribute("data-quiz-caption-group");
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(node);
        }
        for (const nodes of groups.values()) {
          const side = nodes[0].getAttribute("data-quiz-caption-side");
          let edge = Number(nodes[0].getAttribute("data-quiz-caption-edge"));
          // A caption under labelled groups is measured from the painted bottom
          // of their number labels, not from the boxes or the text baseline.
          if (side === "below") for (const anchor of svg.querySelectorAll("[data-quiz-caption-anchor]")) {
            if (anchor.getAttribute("data-quiz-caption-anchor") !== nodes[0].getAttribute("data-quiz-caption-group")) continue;
            const box=anchor.getBBox();
            edge=Math.max(edge,box.y+box.height);
          }
          const boxes = nodes.map(node=>node.getBBox());
          const delta = side==="above"
            ? Math.min(0, edge-captionGap/scale-Math.max(...boxes.map(box=>box.y+box.height)))
            : Math.max(0, edge+captionGap/scale-Math.min(...boxes.map(box=>box.y)));
          if (Number.isFinite(delta) && delta) for (const node of nodes) {
            node.setAttribute("y", Number(node.getAttribute("y"))+delta);
          }
        }
      }
      let top = Infinity;
      let bottom = -Infinity;
      let left = Infinity, right = -Infinity;
      for (const part of svg.querySelectorAll("path,rect,circle,ellipse,line,polyline,polygon,text")) {
        const box = part.getBBox();
        const paint = getComputedStyle(part);
        const stroke = paint.stroke === "none" ? 0 : (parseFloat(paint.strokeWidth) || 0) / 2;
        top = Math.min(top, box.y - stroke);
        bottom = Math.max(bottom, box.y + box.height + stroke);
        left = Math.min(left, box.x - stroke);
        right = Math.max(right, box.x + box.width + stroke);
      }
      const viewHeight = bottom - top;
      if (!Number.isFinite(viewHeight) || viewHeight <= 0) return;
      const fittedWidth = right - left;
      if (Number.isFinite(fittedWidth) && fittedWidth > 0) {
        svg.setAttribute("viewBox", [left, top, fittedWidth, viewHeight].join(" "));
        svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
        svg.style.setProperty("--quiz-figure-width", (fittedWidth * scale / fontSize) + "em");
      } else {
        svg.setAttribute("viewBox", [viewX, top, viewWidth, viewHeight].join(" "));
      }
      svg.style.setProperty("--quiz-tip-figure-height", (viewHeight * scale / fontSize) + "em");
    };
    fit();
    if (document.fonts && document.fonts.status === "loading") {
      document.fonts.ready.then(fit);
    }
  }
}

function pm3PromptVisual(spec){
  if(!spec)return null;
  const data=spec.kind==="figure"?spec.spec:spec.kind==="base-ten-blocks"?["base-ten-blocks",spec.places]:spec.kind==="estimate-counters"?["estimate-counters",spec]:null;
  const element=quizTipVisual(data, data?.[0]==="fraction"||data?.[0]==="grid-shaded"||data?.[0]==="pie", true);
  if(element){
    if(data[0]==="fraction")element.querySelectorAll("text").forEach(t=>t.remove());
    element.querySelectorAll("svg").forEach(svg=>svg.setAttribute("aria-label","Picture for this question"));
  }
  return element;
}
function quizPromptParts(question) {
  const text = question.prompt;
  // Only split independent stimuli, never numbers/words embedded in a question.
  // New banks may supply explicit promptParts with roles for more complex stimuli.
  if (Array.isArray(question.promptParts) && question.promptParts.length &&
      question.promptParts.every(p=>p&&typeof p.text==="string"&&["question","sample"].includes(p.role))) {
    return question.promptParts;
  }
  const match = /^(Complete the pattern:|What is the number pattern\?|Where does .+ fit in the order:|Find the missing number:|Count (?:up|down) by [^.]+\. Which number in the pattern is wrong\?) (.+)$/.exec(text);
  if (match) return [{role:"question",text:match[1]},{role:"sample",text:match[2]}];
  const comparison = /^(Complete) (.+_{3,}.+)$/.exec(text);
  if (comparison) return [{role:"question",text:comparison[1]},{role:"sample",text:comparison[2]}];
  const survey = /^(Here are the survey answers:) (.+?\.) (How many people chose .+\?)$/.exec(text);
  if (survey) return [{role:"question",text:survey[1]},{role:"sample",text:survey[2]},{role:"question",text:survey[3]}];
  // Existing context-vocabulary items explicitly identified by their original bank IDs.
  if (["P3-ENG-VOCAB-008","P3-ENG-VOCAB-012","P3-ENG-VOCAB-015"].includes(question.id)) {
    const context = /^(.+?[.!?][”"']?) ((?:What|Which|How) .+\?(?: Choose all that fit\.)?)$/.exec(text);
    if (context) return [{role:"question",text:context[2]},{role:"sample",text:context[1]}];
  }
  return [{role:"question",text}];
}
function appendQuizPrompt(prompt, question) {
  const parts=quizPromptParts(question);
  if(parts.length===1&&parts[0].role==="question"){
    const text=document.createElement("span");
    text.className="font-secondary-underline";
    addEnglishWordHints(text, parts[0].text);
    prompt.append(text);
    return;
  }
  const flow=document.createElement("span");
  flow.className="quiz-prompt-flow";
  parts.forEach((part,i)=>{
    if(i)flow.append(document.createTextNode("\n"));
    const text=document.createElement(part.role==="sample"?"strong":"span");
    if(part.role==="sample")text.className="quiz-prompt-sample";
    else text.className="font-secondary-underline";
    addEnglishWordHints(text,part.text);
    flow.append(text);
  });
  prompt.append(flow);
}
function renderPM3Question() {
  const session = activeQuiz;
  if (!session || session.kind !== "pm3-basics") return;
  hideEnglishTooltip();
  equationScrollCleanup?.();
  equationScrollCleanup = null;
  matchingCleanup?.();
  matchingCleanup = null;
  const question = session.questions[session.currentIndex];
  const card = quizContent;
  card.classList.add("math-basics-card");
  card.dataset.questionId = question.id;
  card.replaceChildren();
  const prompt = document.createElement("div");
  const pictures = [];
  prompt.className = "math-basics-question-text";
  appendQuizPrompt(prompt, question);
  if(question.promptVisual){
    const picture=pm3PromptVisual(question.promptVisual);
    if(!picture)throw Error("Question picture is unavailable.");
    pictures.push(picture);
  }
  if (question.type === "image-question") {
    const picture = document.createElement("div");
    picture.className = "math-basics-picture";
    picture.append(pm3Shape(question.image));
    pictures.push(picture);
    card.append(createQuizQuestionForm(question, prompt, pm3ChoiceOptions(question, false), pictures));
  } else if (question.type === "image-choice") {
    card.append(createQuizQuestionForm(question, prompt, pm3ChoiceOptions(question, true), pictures));
  } else if (["choice", "multiple-choice", "true-false"].includes(question.type)) {
    card.append(createQuizQuestionForm(question, prompt, pm3ChoiceOptions(question, false), pictures));
  } else if (question.type === "typing") {
    card.append(createQuizQuestionForm(question, prompt, pm3TypingAnswer(question), pictures));
  } else if (question.type === "sort") {
    card.append(createQuizQuestionForm(question, prompt, pm3SortAnswer(question), pictures));
  } else if (question.type === "matching") {
    card.append(createQuizQuestionForm(question, prompt, pm3MatchingAnswer(question), pictures));
  } else if (question.type === "fill-blanks") {
    card.append(createQuizQuestionForm(question, prompt, pm3FillBlanksAnswer(question), pictures));
  } else if (question.type === "written-answer") {
    card.append(createQuizQuestionForm(question, prompt, pm3WrittenAnswer(), pictures));
  } else {
    throw new Error("Unknown question style.");
  }
  fitQuizTipDiagrams(card);
  quizContent.scrollTop = 0;
  updateQuizProgress();
}

async function loadPrimary3Quiz(entry, button) {
  const {topic,file}=entry;
  if (activeQuiz && !activeQuiz.completed) return;
  resetQuizContent();
  const run = quizRenderRun;
  const load = beginQuizLoadProgress(button, run);
  let ready = false;
  try {
    const owner=signedInUserId;
    const path="./id/"+file;
    const response=await fetch(path,{cache:"no-store"});
    if(!response.ok)throw new Error("Questions could not load.");
    const bank=await response.json();
    if(!Array.isArray(bank)||bank.length<PM3_SETTINGS.questionsPerAttempt||bank.some(question=>!question.explanation))throw new Error("Questions or explanations are missing.");
    updateQuizLoadProgress(load, 20);
    const history=await pm3ReadHistory(owner, progress => updateQuizLoadProgress(load, progress));
    if(run!==quizRenderRun||owner!==signedInUserId)return;
    const questions=selectPM3TopicQuestions(bank,topic,history);
    updateQuizLoadProgress(load, 90);
    quizToolbarName.textContent = entry.name;
    const answers = questions.map(() => {
      const state = document.createElement("input");
      state.dataset.checked = "false";
      state.dataset.correct = "false";
      return state;
    });
    startQuiz(questions,answers,"pm3-basics",entry);
    activeQuiz.owner=owner;
    activeQuiz.history={attemptId:crypto.randomUUID(),subject:entry.subject,quizId:entry.id,level:entry.level,topic,startedAt:activeQuiz.startedAt,answers:[]};
    renderPM3Question();
    ready = true;
  } catch (error) {
    if (run !== quizRenderRun) return;
    quizContent.textContent = topic + " could not load. Please try again.";
  } finally {
    finishQuizLoadProgress(load, ready);
  }
}

// Multiple choice is checked only by its local Submit button.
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
    if (chosen) {
      button.classList.add(required ? "is-right" : "is-wrong");
      const mark = button.parentElement.querySelector(".quiz-answer-status");
      setQuizAnswerStatus(mark, required, required ? "Correct selection" : "Incorrect selection");
    } else if (required) {
      quizCorrectChoice(button);
    }
  }
  pm3CommitAnswer(correct);
}

quizNextButton.addEventListener("click", () => {
  const session = activeQuiz;
  if (!session || session.kind !== "pm3-basics" || session.completed || session.expired || quizSaving) return;
  if (session.answers[session.currentIndex].dataset.checked !== "true" ||
      session.currentIndex >= session.questions.length - 1) return;
  session.currentIndex += 1;
  renderPM3Question();
  resumeQuizClock();
});

;(() => {
"use strict";
const mainPage=document.getElementById('main-page');
let windowLayer=100;
const raiseWindow=win=>{win.style.zIndex=String(++windowLayer);};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const popupAction=(name,label,attrs='',type='button')=>'<button type="'+type+'" '+attrs+' data-popup-icon="'+name+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+popupIcon(name)+'</button>';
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
   if(button.matches('[data-form-tab]'))label.classList.toggle('marker',!button.hasAttribute('data-score-subject'));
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
const listScroll = createScrollControls(document.getElementById("quiz-levels"));
quizListPanel.append(listScroll.footer);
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
 const activeGroup=String(subjectGroup(scoreSubject||navigationSubject));
 win.querySelector('h2').dataset.subjectGroup=activeGroup;
 tabs.dataset.subjectGroup=activeGroup;
 const top=body.scrollTop;
 tabs.innerHTML=names.map(subject=>{
  const active=subject===scoreSubject;
  return '<button type="button" data-form-tab="'+esc(subject)+'" data-score-subject="'+esc(subject)+'" data-subject-group="'+subjectGroup(subject)+'" class="'+(active?'selected':'')+'" aria-pressed="'+active+'"><span class="shared-focus-text"><span class="shared-label-text">'+esc(subject)+'</span></span></button>';
 }).join('');
 const groups=groupedScoreRecords(scoreSubject,records);
 body.dataset.subjectGroup=String(subjectGroup(scoreSubject));
 body.innerHTML=groups.length?groups.map(([level,rows])=>{
  const key=JSON.stringify([scoreSubject,level]),open=scoreFolds.get(key)??true;
  return '<section class="record-date-group"><button class="entry-row" type="button" data-category-toggle="'+esc(level)+'" data-score-level="'+esc(level)+'" aria-expanded="'+open+'"><strong>'+esc(level)+'</strong><span aria-hidden="true">'+popupIcon('right')+'</span></button><div role="table" aria-label="'+esc(level+' scores')+'" data-category-rows'+(open?'':' hidden')+'>'+rows.map(record=>{
   const date=scoreDate(String(record.date||'').slice(0,10))||'-',percent=Math.round(100*record.score/record.total)+'%';
   const quizTitle=scoreQuizTitle(record),name=quizTitle+(record.timedOut?' (TO)':''),fullName=quizTitle+(record.timedOut?' (Timed out)':'');
   return '<div class="score-record" role="row"><span role="cell"><span class="cell-text" title="'+esc(fullName)+'">'+esc(name)+'</span></span><span role="cell" title="'+esc(date)+'">'+esc(date)+'</span><span role="cell">'+esc(percent)+'</span></div>';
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
 win.innerHTML='<div class="wallet-form"><div class="wallet-row"><h2><span class="marker">Score</span></h2><div class="wallet-actions">'+popupAction('pin','Pin window','data-score-pin aria-pressed="false"')+popupAction('close','Close','data-close hidden')+'</div></div><div class="wallet-actions score-tabs" data-score-tabs aria-label="Subjects"></div><div class="wallet-scroll" data-popup-scroll-body></div></div>';
 const scroll = createScrollControls(win.querySelector('[data-popup-scroll-body]'));
 win.querySelector('.wallet-form').append(scroll.footer);
 mainPage.append(win);scoreWindow=win;
 win.addEventListener('close',()=>{scroll.disconnect();if(scoreWindow===win){scoreWindow=null;scoreOwner=null;scoreButton.setAttribute('aria-expanded','false');}win.remove();},{once:true});
 win.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-close')){win.close();return;}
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
