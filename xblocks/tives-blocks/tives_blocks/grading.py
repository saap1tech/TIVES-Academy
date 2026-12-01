"""Classroom grading used by the loopback server and Open edX."""
from math import isfinite

GRADED = {"mcq", "multi", "numeric", "order", "sketch"}
PUBLIC = {"id", "type", "prompt", "options", "axes", "predict"}


def number(value):
    return type(value) in (float, int) and -1e12<=value<=1e12 and isfinite(value)


def public_lesson(lesson):
    return {
        **{key: value for key, value in lesson.items() if key not in ("checks", "socratic")},
        "checks": [
            {key: value for key, value in check.items() if key in PUBLIC}
            for check in lesson.get("checks", [])
        ],
    }


def sketch_matches(value, axes, expected):
    if not isinstance(value, list) or not 5 <= len(value) <= 160:
        return False
    if any(not isinstance(p, list) or len(p) != 2 or not all(number(v) for v in p) for p in value):
        return False
    xmin, xmax = axes["xr"]
    ymin, ymax = axes["yr"]
    if any(not (xmin <= x <= xmax and ymin <= y <= ymax) for x, y in value):
        return False
    points = sorted(dict(value).items())
    if len(points) < 5 or points[-1][0] - points[0][0] < .65 * (xmax - xmin):
        return False
    lower_x, lower_y = min(points, key=lambda point: point[1])
    fall = points[0][1] - lower_y
    rise = points[-1][1] - lower_y
    return (expected.get("shape") == "valley"
            and abs(lower_x - expected["minimumNear"]) <= expected.get("tolerance", .4)
            and min(fall, rise) >= .18 * (ymax - ymin))


def is_correct(check, value):
    kind = check["type"]
    expected = check.get("answer")
    if kind == "mcq":
        return type(value) is int and value == expected
    if kind in ("multi", "order"):
        if not isinstance(value, list) or not all(type(item) is int for item in value):
            return False
        return sorted(value) == sorted(expected) if kind == "multi" else value == expected
    if kind == "numeric":
        return number(value) and abs(value - expected) <= check.get("tolerance", 0)
    if kind == "sketch":
        return sketch_matches(value, check["axes"], check["expect"])
    return False


def answer(lesson, check_id, value):
    check = next((entry for entry in lesson.get("checks", []) if entry["id"] == check_id), None)
    if not check:
        raise ValueError("Check not found.")
    if check["type"] == "open":
        if not isinstance(value, str) or not 1 <= len(value.strip()) <= 2000:
            raise ValueError("Write a short response first.")
        return {"correct": None, "feedback": "Response recorded for review."}
    correct = is_correct(check, value)
    feedback = check.get("feedback")
    # Wrong answers get a probe. Keep answer-specific explanations on the server.
    if isinstance(feedback, list):
        feedback = feedback[value] if correct and type(value) is int and 0 <= value < len(feedback) else None
    if isinstance(feedback, dict):
        feedback = feedback.get("correct" if correct else "hint")
    if not isinstance(feedback, str):
        feedback = "That matches the board." if correct else "Which calculation or observation on the board could test your answer?"
    return {"correct": correct, "feedback": feedback}


def position(lesson, segment, seconds):
    if segment not in {item["id"] for item in lesson["segments"]} or not number(seconds) or not 0 <= seconds <= 1800:
        raise ValueError("Invalid lesson position.")
    return {"segment": segment, "seconds": seconds}


def after_attempts(lesson, check_id, count):
    check=next((entry for entry in lesson.get("checks",[]) if entry["id"]==check_id),None)
    if not check or count<2:
        raise ValueError("Try the check twice before showing its explanation.")
    key=check.get("answer")
    kind=check["type"]
    if kind=="numeric":
        response=f"The expected value is {key}."
    elif kind=="mcq":
        response=check["options"][key]
    elif kind in ("multi","order"):
        response=" → ".join(check["options"][index] for index in key)
    elif kind=="sketch":
        response=f"The loss is lowest near w = {check['expect']['minimumNear']}. It rises on both sides."
    else:
        response="Review the prompt against the examples. The instructor can assess your response."
    feedback=check.get("feedback")
    if isinstance(feedback,dict):
        explanation=feedback.get("correct")
        if explanation:response+=" "+explanation
    if kind=="mcq" and isinstance(feedback,list) and len(feedback)>key:
        response+=" "+feedback[key]
    return {"feedback":response}
