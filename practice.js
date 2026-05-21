let questions = [];
let currentQuestion = null;

const signupState = JSON.parse(localStorage.getItem("satTutorSignup") || "{}");
if (!signupState.verified) {
  window.location.href = "signin.html";
}

const sectionSelect = document.querySelector("#practiceSection");
const difficultySelect = document.querySelector("#practiceDifficulty");
const loadButton = document.querySelector("#loadPractice");
const practiceCard = document.querySelector("#practiceCard");

async function loadBank() {
  try {
    const response = await fetch("generated/question_bank.json");
    if (!response.ok) {
      throw new Error("Question bank file could not be loaded.");
    }
    questions = await response.json();
  } catch (error) {
    questions = window.FALLBACK_QUESTION_BANK || [];
    practiceCard.innerHTML = '<div class="empty-state">Loaded sample questions. For all 6,000 questions, open this through the backend server instead of the file link.</div>';
  }
}

function feedbackFor(question, correct) {
  if (correct) {
    return `Correct. Skill: ${question.skill}. ${question.explanation}`;
  }
  return `Not quite. Skill to review: ${question.skill}. ${question.explanation}`;
}

function loadQuestionHistory() {
  return JSON.parse(localStorage.getItem("satTutorPracticeHistory") || "{}");
}

function saveQuestionHistory(history) {
  localStorage.setItem("satTutorPracticeHistory", JSON.stringify(history));
}

function choosePracticeQuestion(pool, section, difficulty) {
  const key = `${section}:${difficulty}`;
  const history = loadQuestionHistory();
  const used = new Set(history[key] || []);
  let available = pool.filter((question) => !used.has(question.id));

  if (!available.length) {
    available = pool;
    history[key] = [];
  }

  const selected = available[Math.floor(Math.random() * available.length)];
  history[key] = Array.from(new Set([...(history[key] || []), selected.id]));
  saveQuestionHistory(history);
  return selected;
}

function renderQuestion() {
  const section = sectionSelect.value;
  const difficulty = difficultySelect.value;
  const pool = questions.filter((question) => question.section === section && question.difficulty === difficulty);
  if (!pool.length) {
    practiceCard.innerHTML = '<div class="empty-state">No question is available for this section and difficulty yet.</div>';
    return;
  }
  currentQuestion = choosePracticeQuestion(pool, section, difficulty);

  const answerArea = currentQuestion.choices.length
    ? `<div class="practice-options">
        ${currentQuestion.choices.map((choice) => `
          <button type="button" data-answer="${choice.label}" class="provider-button">
            ${choice.label}. ${choice.text}
          </button>
        `).join("")}
      </div>`
    : `<form id="studentResponseForm" class="student-response-form">
        <label>
          Your answer
          <input id="studentResponseInput" required placeholder="Enter a number" />
        </label>
        <button class="primary-action" type="submit">Check answer</button>
      </form>`;

  practiceCard.innerHTML = `
    <p class="eyebrow">${currentQuestion.section} - ${currentQuestion.difficulty}</p>
    <h2>${currentQuestion.skill}</h2>
    <p>${currentQuestion.prompt}</p>
    ${answerArea}
    <p id="practiceFeedback" class="status-text"></p>
  `;

  practiceCard.querySelectorAll("[data-answer]").forEach((button) => {
    button.addEventListener("click", () => {
      const correct = button.dataset.answer === currentQuestion.answer;
      document.querySelector("#practiceFeedback").textContent = feedbackFor(currentQuestion, correct);
    });
  });

  const responseForm = document.querySelector("#studentResponseForm");
  if (responseForm) {
    responseForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const typed = document.querySelector("#studentResponseInput").value.trim();
      const correct = typed === String(currentQuestion.answer);
      document.querySelector("#practiceFeedback").textContent = feedbackFor(currentQuestion, correct);
    });
  }
}

loadButton.addEventListener("click", renderQuestion);

loadBank().then(renderQuestion);
