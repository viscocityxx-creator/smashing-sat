let bank = [];
let moduleQuestions = [];
let answers = {};
let currentIndex = 0;
let timer = null;
let secondsLeft = 0;
let moduleStartSeconds = 0;
let answerEvents = {};
let fullTestMode = false;
let fullTestPlan = [];
let currentModuleIndex = 0;
let fullTestResults = [];
const maxFreeFullTests = 3;
const maxFreeAiQuestions = 3;
let latestScoreContext = null;

const signupState = JSON.parse(localStorage.getItem("satTutorSignup") || "{}");
if (!signupState.verified) {
  window.location.href = "signin.html";
}

const setupForm = document.querySelector("#testSetup");
const modeSelect = document.querySelector("#testMode");
const singleModuleControls = document.querySelectorAll(".single-module-only");
const sectionSelect = document.querySelector("#testSection");
const difficultySelect = document.querySelector("#testDifficulty");
const countSelect = document.querySelector("#questionCount");
const moduleLabel = document.querySelector("#moduleLabel");
const timerLabel = document.querySelector("#timerLabel");
const questionNav = document.querySelector("#questionNav");
const startPanel = document.querySelector("#startPanel");
const questionPanel = document.querySelector("#questionPanel");
const scorePanel = document.querySelector("#scorePanel");
const testActions = document.querySelector("#testActions");
const prevQuestion = document.querySelector("#prevQuestion");
const nextQuestion = document.querySelector("#nextQuestion");
const submitTest = document.querySelector("#submitTest");

function updateSetupMode() {
  const fullMode = modeSelect.value === "full";
  singleModuleControls.forEach((control) => {
    control.classList.toggle("hidden", fullMode);
  });
  setupForm.querySelector("button").textContent = fullMode ? "Start full adaptive SAT" : "Start timed module";
}

function isPremiumActive() {
  return localStorage.getItem("satTutorPremium") === "true";
}

function fullAdaptiveAttempts() {
  return Number(localStorage.getItem("satTutorFullAdaptiveAttempts") || "0");
}

function recordFullAdaptiveAttempt() {
  localStorage.setItem("satTutorFullAdaptiveAttempts", String(fullAdaptiveAttempts() + 1));
}

function aiQuestionCount() {
  return Number(localStorage.getItem("satTutorAiQuestionCount") || "0");
}

function recordAiQuestion() {
  localStorage.setItem("satTutorAiQuestionCount", String(aiQuestionCount() + 1));
}

function aiQuestionsRemaining() {
  return Math.max(0, maxFreeAiQuestions - aiQuestionCount());
}

function showPremiumRequired() {
  startPanel.classList.remove("hidden");
  questionPanel.classList.add("hidden");
  scorePanel.classList.add("hidden");
  testActions.classList.add("hidden");
  moduleLabel.textContent = "Premium required";
  timerLabel.textContent = "--:--";
  startPanel.innerHTML = `
    <p class="test-eyebrow">Premium access</p>
    <h2>Your 3 free full adaptive SAT tests are complete.</h2>
    <p>To keep using the full adaptive SAT test, upgrade to premium. Premium also includes one-on-one tutoring, targeted review, and a study plan based on your score report.</p>
    <a class="premium-link-button" href="premium.html">View premium benefits</a>
  `;
}

function loadQuestionHistory() {
  return JSON.parse(localStorage.getItem("satTutorQuestionHistory") || "{}");
}

function saveQuestionHistory(history) {
  localStorage.setItem("satTutorQuestionHistory", JSON.stringify(history));
}

function selectQuestions(section, difficulty, count) {
  const pool = bank.filter((question) => question.section === section && question.difficulty === difficulty);
  if (!pool.length) {
    return [];
  }

  const key = `${section}:${difficulty}`;
  const history = loadQuestionHistory();
  const used = new Set(history[key] || []);
  const unused = shuffle(pool.filter((question) => !used.has(question.id)));
  const repeats = shuffle(pool.filter((question) => used.has(question.id)));
  const selected = unused.slice(0, count);

  if (selected.length < count && repeats.length) {
    selected.push(repeats[0]);
  }

  history[key] = Array.from(new Set([
    ...(history[key] || []),
    ...selected.map((question) => question.id),
  ]));

  if (history[key].length > pool.length - 1) {
    history[key] = selected.map((question) => question.id);
  }

  saveQuestionHistory(history);
  return selected;
}

function apiAvailable() {
  return window.location.protocol === "http:" || window.location.protocol === "https:";
}

async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.ok === false) {
    throw new Error(data.error || "Request failed.");
  }

  return data;
}

async function loadBank() {
  try {
    const response = await fetch("generated/question_bank.json");
    if (!response.ok) {
      throw new Error("Question bank file could not be loaded.");
    }
    bank = await response.json();
  } catch (error) {
    bank = window.FALLBACK_QUESTION_BANK || [];
    startPanel.innerHTML = `
      <p class="test-eyebrow">Sample mode</p>
      <h2>Sample questions loaded</h2>
      <p>Your full 6,000-question bank exists, but the browser blocked the local JSON file. Open this through the backend server to use the full bank.</p>
    `;
  }
}

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function moduleSeconds(section, count) {
  const fullModuleSeconds = section === "english" ? 39 * 60 : 43 * 60;
  const fullModuleCount = section === "english" ? 33 : 27;
  return Math.round(fullModuleSeconds * (count / fullModuleCount));
}

function moduleTitle(module) {
  const sectionName = module.section === "english" ? "Reading and Writing" : "Math";
  return `${sectionName} Module ${module.moduleNumber}`;
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function startTimer() {
  clearInterval(timer);
  timerLabel.textContent = formatTime(secondsLeft);
  timer = setInterval(() => {
    secondsLeft -= 1;
    timerLabel.textContent = formatTime(Math.max(secondsLeft, 0));

    if (secondsLeft <= 0) {
      clearInterval(timer);
      finishTest();
    }
  }, 1000);
}

function startModule(event) {
  event.preventDefault();

  if (modeSelect.value === "full") {
    startFullSat();
    return;
  }

  fullTestMode = false;
  fullTestResults = [];
  const section = sectionSelect.value;
  const difficulty = difficultySelect.value;
  const count = Number(countSelect.value);
  beginModule({ section, difficulty, count, moduleNumber: 1 });
}

function beginModule(module) {
  const { section, difficulty, count } = module;
  const selectedQuestions = selectQuestions(section, difficulty, count);
  if (!selectedQuestions.length) {
    startPanel.classList.remove("hidden");
    questionPanel.classList.add("hidden");
    testActions.classList.add("hidden");
    startPanel.innerHTML = "<h2>No questions available</h2><p>Try a different section or difficulty, or open the app through the backend server.</p>";
    return;
  }

  moduleQuestions = selectedQuestions;
  answers = {};
  answerEvents = {};
  currentIndex = 0;
  secondsLeft = moduleSeconds(section, count);
  moduleStartSeconds = secondsLeft;

  moduleLabel.textContent = fullTestMode ? `${moduleTitle(module)} - ${difficulty}` : `${section === "english" ? "Reading and Writing" : "Math"} - ${difficulty}`;
  setupForm.querySelector("button").textContent = fullTestMode ? "Restart full test" : "Restart module";
  startPanel.classList.add("hidden");
  scorePanel.classList.add("hidden");
  questionPanel.classList.remove("hidden");
  testActions.classList.remove("hidden");

  renderQuestion();
  startTimer();
}

function startFullSat() {
  if (!isPremiumActive() && fullAdaptiveAttempts() >= maxFreeFullTests) {
    showPremiumRequired();
    return;
  }

  fullTestMode = true;
  fullTestResults = [];
  currentModuleIndex = 0;
  fullTestPlan = [
    { section: "english", difficulty: "medium", count: 33, moduleNumber: 1 },
    { section: "english", difficulty: "adaptive", count: 33, moduleNumber: 2 },
    { section: "math", difficulty: "medium", count: 27, moduleNumber: 1 },
    { section: "math", difficulty: "adaptive", count: 27, moduleNumber: 2 },
  ];
  beginModule(fullTestPlan[currentModuleIndex]);
}

function adaptiveDifficulty(previousResults) {
  const percent = Math.round((previousResults.filter((result) => result.correct).length / previousResults.length) * 100);
  if (percent >= 75) return "hard";
  if (percent >= 45) return "medium";
  return "easy";
}

function renderNav() {
  questionNav.innerHTML = moduleQuestions.map((_, index) => `
    <button type="button" class="${index === currentIndex ? "active" : ""} ${answers[index] ? "answered" : ""}" data-index="${index}">
      ${index + 1}
    </button>
  `).join("");

  questionNav.querySelectorAll("[data-index]").forEach((button) => {
    button.addEventListener("click", () => {
      currentIndex = Number(button.dataset.index);
      renderQuestion();
    });
  });
}

function renderQuestion() {
  const question = moduleQuestions[currentIndex];
  renderNav();

  const answer = answers[currentIndex] || "";
  const answerMarkup = question.choices.length
    ? `<div class="answer-options">
        ${question.choices.map((choice) => `
          <button type="button" class="${answer === choice.label ? "selected" : ""}" data-choice="${choice.label}">
            ${choice.label}. ${choice.text}
          </button>
        `).join("")}
      </div>`
    : `<form id="freeResponseForm" class="free-response-form">
        <label>
          Student-produced response
          <input id="freeResponseInput" value="${answer}" placeholder="Enter answer" required />
        </label>
        <button type="submit">Save</button>
      </form>`;

  questionPanel.innerHTML = `
    <p class="test-eyebrow">Question ${currentIndex + 1} of ${moduleQuestions.length} - ${question.skill}</p>
    <h2>${question.id}</h2>
    <p>${question.prompt}</p>
    ${answerMarkup}
  `;

  questionPanel.querySelectorAll("[data-choice]").forEach((button) => {
    button.addEventListener("click", () => {
      answers[currentIndex] = button.dataset.choice;
      answerEvents[currentIndex] = {
        answeredAtSecond: moduleStartSeconds - secondsLeft,
        answer: button.dataset.choice,
      };
      renderQuestion();
    });
  });

  const freeResponseForm = document.querySelector("#freeResponseForm");
  if (freeResponseForm) {
    freeResponseForm.addEventListener("submit", (event) => {
      event.preventDefault();
      answers[currentIndex] = document.querySelector("#freeResponseInput").value.trim();
      answerEvents[currentIndex] = {
        answeredAtSecond: moduleStartSeconds - secondsLeft,
        answer: answers[currentIndex],
      };
      renderQuestion();
    });
  }

  prevQuestion.disabled = currentIndex === 0;
  nextQuestion.disabled = currentIndex === moduleQuestions.length - 1;
}

function finishTest() {
  clearInterval(timer);

  const results = moduleQuestions.map((question, index) => {
    const studentAnswer = answers[index] || "";
    const correct = String(studentAnswer).trim().toLowerCase() === String(question.answer).trim().toLowerCase();
    const answeredAtSecond = answerEvents[index]?.answeredAtSecond ?? null;
    return { question, studentAnswer, correct, answeredAtSecond };
  });

  const correctCount = results.filter((result) => result.correct).length;
  const percent = Math.round((correctCount / moduleQuestions.length) * 100);

  if (fullTestMode) {
    finishFullTestModule(results, correctCount, percent);
    return;
  }

  renderScoreReport(results, correctCount, percent, "Module complete");
}

function finishFullTestModule(results, correctCount, percent) {
  const module = fullTestPlan[currentModuleIndex];
  fullTestResults.push({
    module,
    results,
    correctCount,
    percent,
  });

  currentModuleIndex += 1;

  if (currentModuleIndex >= fullTestPlan.length) {
    const allResults = fullTestResults.flatMap((moduleResult) => moduleResult.results);
    const totalCorrect = allResults.filter((result) => result.correct).length;
    const totalPercent = Math.round((totalCorrect / allResults.length) * 100);
    renderFullTestReport(allResults, totalCorrect, totalPercent);
    return;
  }

  const nextModule = fullTestPlan[currentModuleIndex];
  if (nextModule.difficulty === "adaptive") {
    nextModule.difficulty = adaptiveDifficulty(results);
  }

  showModuleTransition(module, nextModule, correctCount, percent);
}

function showModuleTransition(completedModule, nextModule, correctCount, percent) {
  clearInterval(timer);
  questionPanel.classList.add("hidden");
  testActions.classList.add("hidden");
  scorePanel.classList.remove("hidden");
  moduleLabel.textContent = "Module complete";
  timerLabel.textContent = "Paused";

  scorePanel.innerHTML = `
    <p class="test-eyebrow">Adaptive SAT progress</p>
    <h2>${moduleTitle(completedModule)} complete</h2>
    <p>You answered ${correctCount} questions correctly for ${percent}% on this module.</p>
    <p>Your next module is <strong>${moduleTitle(nextModule)}</strong>. Difficulty selected: <strong>${nextModule.difficulty}</strong>.</p>
    <button id="continueFullTest" type="button">Continue to next module</button>
  `;

  document.querySelector("#continueFullTest").addEventListener("click", () => {
    beginModule(nextModule);
  });
}

function renderFullTestReport(results, correctCount, percent) {
  recordFullAdaptiveAttempt();
  renderScoreReport(results, correctCount, percent, "Full adaptive SAT complete", fullTestResults);
}

function renderScoreReport(results, correctCount, percent, title, moduleBreakdown = null) {
  const weakSkills = {};

  results.forEach((result) => {
    if (!result.correct) {
      weakSkills[result.question.skill] = (weakSkills[result.question.skill] || 0) + 1;
    }
  });

  const skillText = Object.entries(weakSkills)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([skill]) => skill)
    .join(", ") || "No major weak area found";

  const analysis = buildAiStyleAnalysis(results, correctCount, percent);
  latestScoreContext = {
    percent,
    correctCount,
    totalQuestions: results.length,
    weakSkills: Object.entries(weakSkills).sort((a, b) => b[1] - a[1]).slice(0, 5),
    blanks,
    results: results.slice(0, 20).map((result) => ({
      id: result.question.id,
      skill: result.question.skill,
      format: result.question.format,
      correct: result.correct,
      studentAnswer: result.studentAnswer,
      correctAnswer: result.question.answer,
    })),
  };

  questionPanel.classList.add("hidden");
  testActions.classList.add("hidden");
  scorePanel.classList.remove("hidden");
  moduleLabel.textContent = "Completed";
  timerLabel.textContent = "00:00";

  scorePanel.innerHTML = `
    <p class="test-eyebrow">Score report</p>
    <h2>${title}</h2>
    ${moduleBreakdown ? `
      <div class="module-breakdown">
        ${moduleBreakdown.map((item) => `
          <div>
            <span>${moduleTitle(item.module)}</span>
            <strong>${item.percent}%</strong>
            <p>${item.correctCount}/${item.results.length} correct - ${item.module.difficulty}</p>
          </div>
        `).join("")}
      </div>
    ` : ""}
    <div class="score-grid">
      <div class="score-box"><span>Correct</span><strong>${correctCount}/${results.length}</strong></div>
      <div class="score-box"><span>Percent</span><strong>${percent}%</strong></div>
      <div class="score-box"><span>Review</span><strong>${skillText}</strong></div>
    </div>
    <p>This is automatic scoring with skill feedback. Full AI-written feedback can be added later with an AI API key.</p>
    <section class="ai-analysis">
      <p class="test-eyebrow">AI-style performance analysis</p>
      <h3>${analysis.headline}</h3>
      <p>${analysis.summary}</p>
      <div class="analysis-grid">
        ${analysis.cards.map((card) => `
          <div class="analysis-card">
            <span>${card.label}</span>
            <strong>${card.title}</strong>
            <p>${card.body}</p>
          </div>
        `).join("")}
      </div>
      <div class="tutor-callout">
        <strong>Recommended next step</strong>
        <p>${analysis.tutorRecommendation}</p>
        <a href="premium.html">Use premium tutoring to improve faster</a>
      </div>
    </section>
    <section id="openAiAnalysis" class="einstein-ai-card">
      <div class="einstein-portrait-wrap">
        <img src="assets/einstein-analysis.webp" alt="Einstein-inspired AI analysis portrait" />
      </div>
      <div class="einstein-analysis-copy">
        <p class="test-eyebrow">Einstein-style AI insight</p>
        <h3>Generating personalized feedback...</h3>
        <p>The backend will use your OpenAI API key when the app is running from the server.</p>
      </div>
    </section>
    <section class="ai-study-plan">
      <p class="test-eyebrow">AI study plan</p>
      <h3>Your next steps</h3>
      <ol>
        ${analysis.studyPlan.map((item) => `<li>${item}</li>`).join("")}
      </ol>
    </section>
    <section id="aiTutorBox" class="ai-tutor-box">
      <p class="test-eyebrow">Ask the AI tutor</p>
      <h3>Ask up to 3 free questions about your score.</h3>
      <p id="aiQuestionLimit">You have ${aiQuestionsRemaining()} free AI questions remaining.</p>
      <form id="aiTutorForm" class="free-response-form">
        <label>
          Your question
          <input id="aiTutorQuestion" required placeholder="Example: Why did I miss algebra questions?" />
        </label>
        <button type="submit">Ask AI</button>
      </form>
      <div id="aiTutorAnswer" class="ai-answer"></div>
    </section>
    <div class="review-list">
      ${results.map((result, index) => `
        <div class="review-item ${result.correct ? "" : "missed"}">
          <strong>${index + 1}. ${result.correct ? "Correct" : "Review"} - ${result.question.skill}</strong>
          <p>Your answer: ${result.studentAnswer || "Blank"} | Correct answer: ${result.question.answer}</p>
          <p>${result.question.explanation}</p>
        </div>
      `).join("")}
    </div>
  `;

  requestOpenAiAnalysis(results);
  setupAiTutor();
}

async function requestOpenAiAnalysis(results) {
  const analysisPanel = document.querySelector("#openAiAnalysis");

  if (!analysisPanel) {
    return;
  }

  if (!apiAvailable()) {
    analysisPanel.innerHTML = `
      <div class="einstein-portrait-wrap">
        <img src="assets/einstein-analysis.webp" alt="Einstein-inspired AI analysis portrait" />
      </div>
      <div class="einstein-analysis-copy">
        <p class="test-eyebrow">Einstein-style AI insight</p>
        <h3>Backend required</h3>
        <p>Open the app from the backend server, such as http://localhost:8000/test.html, so your OpenAI API key can stay private on the server.</p>
      </div>
    `;
    return;
  }

  try {
    const result = await apiRequest("/api/ai-analysis", {
      method: "POST",
      body: JSON.stringify({ results }),
    });

    analysisPanel.innerHTML = `
      <div class="einstein-portrait-wrap">
        <img src="assets/einstein-analysis.webp" alt="Einstein-inspired AI analysis portrait" />
      </div>
      <div class="einstein-analysis-copy">
        <p class="test-eyebrow">Einstein-style AI insight - ${result.model}</p>
        ${result.analysisHtml}
      </div>
    `;
  } catch (error) {
    analysisPanel.innerHTML = `
      <div class="einstein-portrait-wrap">
        <img src="assets/einstein-analysis.webp" alt="Einstein-inspired AI analysis portrait" />
      </div>
      <div class="einstein-analysis-copy">
        <p class="test-eyebrow">Einstein-style AI insight</p>
        <h3>AI feedback is not configured yet</h3>
        <p>${error.message}</p>
      </div>
    `;
  }
}

function buildAiStyleAnalysis(results, correctCount, percent) {
  const missed = results.filter((result) => !result.correct);
  const blanks = results.filter((result) => !result.studentAnswer).length;
  const missedBySkill = {};
  const missedByFormat = {};

  missed.forEach((result) => {
    missedBySkill[result.question.skill] = (missedBySkill[result.question.skill] || 0) + 1;
    missedByFormat[result.question.format] = (missedByFormat[result.question.format] || 0) + 1;
  });

  const topSkills = Object.entries(missedBySkill)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const answeredTimes = results
    .map((result) => result.answeredAtSecond)
    .filter((time) => typeof time === "number");
  const averageSeconds = answeredTimes.length
    ? Math.round(answeredTimes.reduce((sum, time) => sum + time, 0) / answeredTimes.length)
    : 0;
  const veryFastWrong = missed.filter((result) => typeof result.answeredAtSecond === "number" && result.answeredAtSecond < 20).length;
  const lateBlanks = blanks >= Math.max(2, Math.ceil(results.length * 0.15));

  const cards = [];

  cards.push({
    label: "Score reason",
    title: scoreBandTitle(percent),
    body: scoreBandReason(percent, correctCount, results.length),
  });

  cards.push({
    label: "Missed question types",
    title: topSkills.length ? topSkills.map(([skill]) => skill).join(", ") : "No repeated weak type",
    body: topSkills.length
      ? `Most missed questions came from ${topSkills.map(([skill, count]) => `${skill} (${count})`).join(", ")}.`
      : "The student did not show a clear repeated weakness in this module.",
  });

  cards.push({
    label: "Test behavior",
    title: behaviorTitle(blanks, veryFastWrong, lateBlanks),
    body: behaviorBody(blanks, veryFastWrong, lateBlanks, averageSeconds),
  });

  if (missedByFormat.student_produced_response) {
    cards.push({
      label: "Math response pattern",
      title: "Typed response practice needed",
      body: "The student missed student-produced response items, so they should practice entering exact numerical answers without relying on answer choices.",
    });
  }

  const summary = topSkills.length
    ? `The score was mainly affected by repeated misses in ${topSkills.map(([skill]) => skill).join(", ")}. The student should review those skills, redo missed questions slowly, and practice similar items until the method feels automatic.`
    : "The score suggests the student has a solid base, but should still review every missed item and look for small accuracy habits.";

  return {
    headline: percent >= 80 ? "Strong performance with targeted review needed." : percent >= 55 ? "Good foundation, but repeated skill gaps are holding the score down." : "The student needs structured review before moving to harder modules.",
    summary,
    cards,
    studyPlan: buildStudyPlan(percent, topSkills, blanks, veryFastWrong),
    tutorRecommendation: tutorRecommendation(percent, topSkills, blanks, veryFastWrong),
  };
}

function buildStudyPlan(percent, topSkills, blanks, veryFastWrong) {
  const mainSkill = topSkills[0]?.[0] || "missed questions";
  const secondSkill = topSkills[1]?.[0] || "timing and accuracy";
  const plan = [
    `Redo every missed ${mainSkill} question slowly and write the reason for each step.`,
    `Practice 10 targeted questions on ${mainSkill}, then 10 more on ${secondSkill}.`,
    "Keep a mistake notebook with columns for skill, why the error happened, and the correct method.",
  ];

  if (blanks > 0) {
    plan.push("Use a skip-and-return strategy so blank questions do not reduce the score unnecessarily.");
  }

  if (veryFastWrong >= 2) {
    plan.push("Before choosing an answer, underline what the question is asking to reduce careless mistakes.");
  }

  if (percent < 70) {
    plan.push("Book a premium tutoring session to rebuild the weakest skill with guided explanation.");
  } else {
    plan.push("Use premium tutoring to polish test strategy and turn small misses into extra points.");
  }

  return plan;
}

function setupAiTutor() {
  const form = document.querySelector("#aiTutorForm");
  const questionInput = document.querySelector("#aiTutorQuestion");
  const answerBox = document.querySelector("#aiTutorAnswer");
  const limitText = document.querySelector("#aiQuestionLimit");

  if (!form) return;

  function renderLimit() {
    const remaining = aiQuestionsRemaining();
    limitText.textContent = `You have ${remaining} free AI questions remaining.`;

    if (remaining <= 0 && !isPremiumActive()) {
      form.classList.add("hidden");
      answerBox.innerHTML = `
        <div class="tutor-callout">
          <strong>Free AI questions exhausted</strong>
          <p>You have used your 3 free AI tutor questions. To learn more about how to improve, upgrade to premium for deeper guidance and one-on-one tutoring.</p>
          <a href="premium.html">Upgrade to premium</a>
        </div>
      `;
    }
  }

  renderLimit();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (aiQuestionsRemaining() <= 0 && !isPremiumActive()) {
      renderLimit();
      return;
    }

    answerBox.textContent = "Thinking...";

    try {
      const result = await apiRequest("/api/ai-chat", {
        method: "POST",
        body: JSON.stringify({
          question: questionInput.value,
          context: latestScoreContext,
        }),
      });

      recordAiQuestion();
      answerBox.textContent = result.answer;
      questionInput.value = "";
      renderLimit();
    } catch (error) {
      answerBox.textContent = error.message;
    }
  });
}

function scoreBandTitle(percent) {
  if (percent >= 85) return "High accuracy";
  if (percent >= 70) return "Moderate accuracy";
  if (percent >= 50) return "Developing accuracy";
  return "Major review needed";
}

function scoreBandReason(percent, correct, total) {
  if (percent >= 85) return `The student answered ${correct} out of ${total} correctly, so the main goal is polishing speed and avoiding small mistakes.`;
  if (percent >= 70) return `The student answered ${correct} out of ${total} correctly, showing good understanding with a few repeated weak spots.`;
  if (percent >= 50) return `The student answered ${correct} out of ${total} correctly, which means some skills are working but others need direct instruction.`;
  return `The student answered ${correct} out of ${total} correctly, so the next step should be guided review and simpler practice before full timed modules.`;
}

function behaviorTitle(blanks, veryFastWrong, lateBlanks) {
  if (lateBlanks) return "Possible pacing issue";
  if (veryFastWrong >= 2) return "Possible careless rushing";
  if (blanks > 0) return "Some unanswered questions";
  return "Answers completed";
}

function behaviorBody(blanks, veryFastWrong, lateBlanks, averageSeconds) {
  if (lateBlanks) return `${blanks} questions were blank, which suggests the student may need pacing practice and a better skip-and-return strategy.`;
  if (veryFastWrong >= 2) return `${veryFastWrong} missed answers were submitted very quickly. That can point to careless reading, rushing, or not checking the exact question being asked.`;
  if (blanks > 0) return `${blanks} questions were left blank. The student should practice making an educated guess when time is low.`;
  return `The student answered all questions. Average answer timing signal was about ${averageSeconds} seconds into the module, so the focus should be accuracy and review.`;
}

function tutorRecommendation(percent, topSkills, blanks, veryFastWrong) {
  const skills = topSkills.length ? topSkills.map(([skill]) => skill).join(", ") : "the missed questions";
  if (percent >= 85) {
    return `Premium one-on-one tutoring can help the student push from good to excellent by reviewing ${skills}, improving timing, and building a final test-day strategy.`;
  }
  if (blanks || veryFastWrong >= 2) {
    return `Premium tutoring is recommended because the pattern suggests both skill review and test-taking behavior need attention. A real tutor can work through ${skills}, pacing, and careless-error prevention.`;
  }
  return `Premium tutoring is recommended so the student can fix ${skills} through guided explanations, targeted drills, and a clear weekly study plan.`;
}

setupForm.addEventListener("submit", startModule);
modeSelect.addEventListener("change", updateSetupMode);

prevQuestion.addEventListener("click", () => {
  currentIndex = Math.max(0, currentIndex - 1);
  renderQuestion();
});

nextQuestion.addEventListener("click", () => {
  currentIndex = Math.min(moduleQuestions.length - 1, currentIndex + 1);
  renderQuestion();
});

submitTest.addEventListener("click", finishTest);

loadBank();
updateSetupMode();
