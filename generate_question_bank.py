from pathlib import Path
import json
import random
import textwrap

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas


OUT_DIR = Path("generated")
OUT_DIR.mkdir(exist_ok=True)

QUESTION_PDF = OUT_DIR / "SAT_Question_Bank.pdf"
ANSWER_PDF = OUT_DIR / "SAT_Answer_Key.pdf"
JSON_PATH = OUT_DIR / "question_bank.json"

DIFFICULTIES = [("easy", 1000), ("medium", 1000), ("hard", 1000)]
LETTERS = ["A", "B", "C", "D"]


def choice_set(correct, distractors):
    values = [correct] + distractors[:3]
    unique = []
    for value in values:
        if value not in unique:
            unique.append(value)
    while len(unique) < 4:
        unique.append(str(int(correct) + len(unique) + 7) if str(correct).lstrip("-").isdigit() else f"Option {len(unique) + 1}")
    random.shuffle(unique)
    answer = LETTERS[unique.index(correct)]
    return [{"label": letter, "text": text} for letter, text in zip(LETTERS, unique)], answer


def english_question(index, difficulty):
    templates = [
        grammar_question,
        transition_question,
        word_choice_question,
        sentence_order_question,
        punctuation_question,
        evidence_question,
    ]
    return templates[index % len(templates)](index, difficulty)


def grammar_question(index, difficulty):
    subjects = ["committee", "research team", "group of students", "collection of essays"]
    subject = subjects[index % len(subjects)]
    if difficulty == "easy":
        correct = "is"
        choices, answer = choice_set(correct, ["are", "were", "be"])
    elif difficulty == "medium":
        correct = "has"
        choices, answer = choice_set(correct, ["have", "having", "were"])
    else:
        correct = "is"
        choices, answer = choice_set(correct, ["are", "have been", "were being"])
    question = (
        f"The {subject}, despite several different opinions from its members, ___ expected "
        f"to submit one final recommendation. Which choice completes the sentence?"
    )
    return make_q("english", difficulty, "Standard English Conventions", question, choices, answer, f"The subject '{subject}' is singular, so the verb must be singular.")


def transition_question(index, difficulty):
    topics = ["online tutoring", "regular practice", "careful note-taking", "reviewing mistakes"]
    topic = topics[index % len(topics)]
    correct = "Therefore" if difficulty == "easy" else "Consequently" if difficulty == "medium" else "For this reason"
    choices, answer = choice_set(correct, ["However", "For example", "In contrast"])
    question = (
        f"Students who practice {topic} often notice patterns in difficult problems. ___, "
        f"they become faster and more accurate over time. Which transition best completes the text?"
    )
    return make_q("english", difficulty, "Transitions", question, choices, answer, "The second sentence gives a result of the first sentence.")


def word_choice_question(index, difficulty):
    pairs = [
        ("precise", ["random", "distant", "fragile"]),
        ("analyze", ["ignore", "decorate", "postpone"]),
        ("consistent", ["temporary", "unclear", "accidental"]),
    ]
    correct, wrong = pairs[index % len(pairs)]
    choices, answer = choice_set(correct, wrong)
    question = (
        f"The tutor asked the student to give a more ___ explanation, one that named each step "
        f"in the solution. Which word best completes the sentence?"
    )
    return make_q("english", difficulty, "Words in Context", question, choices, answer, f"'{correct}' best fits the idea of a clear and exact explanation.")


def sentence_order_question(index, difficulty):
    correct = "Sentence 3 should be placed after sentence 1."
    choices, answer = choice_set(correct, [
        "Sentence 3 should be deleted.",
        "Sentence 2 should be placed after sentence 4.",
        "No change is needed.",
    ])
    question = (
        "(1) Practice tests help students find weak areas. (2) A score report can guide the next study plan. "
        "(3) This makes later practice more focused. (4) Random review is usually less efficient. "
        "Which choice improves the organization of the paragraph?"
    )
    return make_q("english", difficulty, "Expression of Ideas", question, choices, answer, "Sentence 3 refers to finding weak areas, so it should follow sentence 1.")


def punctuation_question(index, difficulty):
    correct = "The student reviewed algebra, grammar, and reading strategies before the exam."
    choices, answer = choice_set(correct, [
        "The student reviewed algebra grammar, and reading strategies before the exam.",
        "The student reviewed algebra, grammar and, reading strategies before the exam.",
        "The student reviewed, algebra, grammar, and reading strategies before the exam.",
    ])
    question = "Which choice uses punctuation correctly?"
    return make_q("english", difficulty, "Punctuation", question, choices, answer, "The items in the list are separated clearly and consistently.")


def evidence_question(index, difficulty):
    correct = "The student improved because she reviewed her mistakes instead of only counting correct answers."
    choices, answer = choice_set(correct, [
        "The student improved because she guessed more often.",
        "The student improved because the test became shorter.",
        "The student improved because she stopped studying vocabulary.",
    ])
    question = (
        "Passage: Maya's first practice test felt discouraging, but she kept a notebook of every missed question. "
        "After two weeks, she noticed that most errors came from rushing through word problems. She slowed down, "
        "underlined key details, and her score rose. Which statement is best supported by the passage?"
    )
    return make_q("english", difficulty, "Reading Inference", question, choices, answer, "The passage links improvement to reviewing mistakes and changing strategy.")


def math_question(index, difficulty):
    if index % 5 == 1:
        return student_produced_math(index, difficulty)

    templates = [
        linear_equation,
        percent_question,
        slope_question,
        system_question,
        quadratic_question,
        geometry_question,
    ]
    return templates[index % len(templates)](index, difficulty)


def linear_equation(index, difficulty):
    factor = {"easy": 2, "medium": 3, "hard": 5}[difficulty]
    x = (index % 17) + factor
    a = factor + (index % 4)
    b = (index % 9) + 3
    c = a * x + b
    correct = str(x)
    choices, answer = choice_set(correct, [str(x + 1), str(x - 1), str(x + factor)])
    question = f"If {a}x + {b} = {c}, what is the value of x?"
    return make_q("math", difficulty, "Linear Equations", question, choices, answer, f"Subtract {b}, then divide by {a}.")


def percent_question(index, difficulty):
    price = 40 + (index % 40) * 5
    rate = {"easy": 10, "medium": 15, "hard": 25}[difficulty]
    correct_value = price * (100 - rate) // 100
    correct = str(correct_value)
    choices, answer = choice_set(correct, [str(correct_value + 5), str(correct_value - 5), str(price + rate)])
    question = f"A book costs ${price}. It is discounted by {rate}%. What is the sale price, in dollars?"
    return make_q("math", difficulty, "Percentages", question, choices, answer, f"Multiply {price} by {(100 - rate) / 100:.2f}.")


def slope_question(index, difficulty):
    x1 = index % 6
    y1 = (index % 5) + 1
    slope = {"easy": 2, "medium": -3, "hard": 4}[difficulty]
    x2 = x1 + 3
    y2 = y1 + slope * 3
    correct = str(slope)
    choices, answer = choice_set(correct, [str(slope + 1), str(-slope), str(slope - 2)])
    question = f"What is the slope of the line passing through ({x1}, {y1}) and ({x2}, {y2})?"
    return make_q("math", difficulty, "Linear Functions", question, choices, answer, "Slope is change in y divided by change in x.")


def system_question(index, difficulty):
    x = (index % 8) + 1
    y = (index % 7) + 2
    s = x + y
    d = x - y
    correct = str(x)
    choices, answer = choice_set(correct, [str(y), str(s), str(abs(d))])
    question = f"If x + y = {s} and x - y = {d}, what is the value of x?"
    return make_q("math", difficulty, "Systems of Equations", question, choices, answer, "Add the equations to get 2x, then divide by 2.")


def quadratic_question(index, difficulty):
    r1 = (index % 7) + 1
    r2 = r1 + {"easy": 1, "medium": 2, "hard": 4}[difficulty]
    correct = str(r1 + r2)
    choices, answer = choice_set(correct, [str(r1 * r2), str(abs(r2 - r1)), str(r1 + r2 + 2)])
    question = f"The equation (x - {r1})(x - {r2}) = 0 has two solutions. What is the sum of the solutions?"
    return make_q("math", difficulty, "Quadratics", question, choices, answer, f"The solutions are {r1} and {r2}, so their sum is {r1 + r2}.")


def geometry_question(index, difficulty):
    width = (index % 9) + 4
    height = width + {"easy": 2, "medium": 5, "hard": 8}[difficulty]
    correct = str(width * height)
    choices, answer = choice_set(correct, [str(2 * (width + height)), str(width + height), str(width * height + width)])
    question = f"A rectangle has width {width} and height {height}. What is its area?"
    return make_q("math", difficulty, "Geometry", question, choices, answer, "Area of a rectangle is width times height.")


def student_produced_math(index, difficulty):
    x = (index % 19) + {"easy": 2, "medium": 5, "hard": 9}[difficulty]
    a = {"easy": 3, "medium": 4, "hard": 7}[difficulty]
    b = (index % 11) + 4
    c = a * x - b
    question = (
        f"Student-produced response: If {a}x - {b} = {c}, what is the value of x? "
        "Enter the answer as a number."
    )
    return make_q(
        "math",
        difficulty,
        "Student-Produced Response",
        question,
        [],
        str(x),
        f"Add {b} to both sides, then divide by {a}.",
        "student_produced_response",
    )


def make_q(section, difficulty, skill, prompt, choices, answer, explanation, item_format="multiple_choice"):
    return {
        "id": "",
        "section": section,
        "difficulty": difficulty,
        "skill": skill,
        "format": item_format,
        "prompt": prompt,
        "choices": choices,
        "answer": answer,
        "explanation": explanation,
    }


def build_questions():
    questions = []
    for section, generator in [("english", english_question), ("math", math_question)]:
        number = 1
        for difficulty, count in DIFFICULTIES:
            for i in range(count):
                q = generator(i, difficulty)
                q["id"] = f"{section.upper()}-{difficulty.upper()}-{number:04d}"
                q["module"] = module_for(section, number)
                questions.append(q)
                number += 1
    return questions


def module_for(section, number):
    module_size = 33 if section == "english" else 27
    return ((number - 1) // module_size) % 2 + 1


def write_wrapped(c, text, x, y, width_chars=95, line_height=11, font="Helvetica", size=9):
    c.setFont(font, size)
    for line in textwrap.wrap(text, width_chars):
        if y < 54:
            c.showPage()
            y = 742
            c.setFont(font, size)
        c.drawString(x, y, line)
        y -= line_height
    return y


def write_question_pdf(questions):
    c = canvas.Canvas(str(QUESTION_PDF), pagesize=letter)
    y = 742
    c.setFont("Helvetica-Bold", 18)
    c.drawString(54, y, "SAT-Style Original Question Bank")
    y -= 28
    y = write_wrapped(c, "Includes 3,000 English questions and 3,000 Math questions. Questions are original practice items, not official SAT questions.", 54, y, 88, 13, size=10)
    y = write_wrapped(c, "Digital-style guide: English questions use short passages and four answer choices. Math questions include calculator-permitted multiple-choice and student-produced responses.", 54, y, 88, 13, size=10)
    y -= 12

    last_heading = None
    for idx, q in enumerate(questions, 1):
        heading = f"{q['section'].title()} - {q['difficulty'].title()} - Module {q['module']}"
        if heading != last_heading:
            if y < 120:
                c.showPage()
                y = 742
            c.setFont("Helvetica-Bold", 14)
            c.drawString(54, y, heading)
            y -= 20
            last_heading = heading

        y = write_wrapped(c, f"{idx}. [{q['id']}] {q['prompt']}", 54, y, 92, 11)
        if q["choices"]:
            for choice in q["choices"]:
                y = write_wrapped(c, f"   {choice['label']}. {choice['text']}", 62, y, 88, 11)
        else:
            y = write_wrapped(c, "   Answer: ____________________", 62, y, 88, 11)
        y -= 8
    c.save()


def write_answer_pdf(questions):
    c = canvas.Canvas(str(ANSWER_PDF), pagesize=letter)
    y = 742
    c.setFont("Helvetica-Bold", 18)
    c.drawString(54, y, "SAT-Style Question Bank Answer Key")
    y -= 30
    for idx, q in enumerate(questions, 1):
        text = f"{idx}. {q['id']} - {q['format']} - Answer: {q['answer']} - {q['explanation']}"
        y = write_wrapped(c, text, 54, y, 100, 11)
        y -= 3
    c.save()


def main():
    random.seed(42)
    questions = build_questions()
    JSON_PATH.write_text(json.dumps(questions, indent=2), encoding="utf-8")
    write_question_pdf(questions)
    write_answer_pdf(questions)
    print(f"Wrote {len(questions)} questions")
    print(QUESTION_PDF)
    print(ANSWER_PDF)
    print(JSON_PATH)


if __name__ == "__main__":
    main()
