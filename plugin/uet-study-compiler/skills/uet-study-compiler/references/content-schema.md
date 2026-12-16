# Hợp đồng dữ liệu JSON — UET CS Study Hub

Tất cả học liệu được lưu dưới:
`C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub\content\courses\<courseId>\`

## 1. `course.json`
```json
{
  "id": "int2214-os",
  "code": "INT2214",
  "title": "Nguyên lý hệ điều hành",
  "credits": 4,
  "semester": "Năm 2 • Cơ sở ngành KHMT",
  "description": "Mô tả ngắn gọn về học phần.",
  "sourcePdfs": [
    { "filename": "os_slides.pdf", "pagesCount": 60, "addedAt": "2026-12-17" }
  ],
  "references": [
    { "id": "ref-ostep", "title": "Operating Systems: Three Easy Pieces", "authorOrOrg": "Arpaci-Dusseau", "url": "https://pages.cs.wisc.edu/~remzi/OSTEP/", "note": "Giáo trình mở chuẩn ĐH" }
  ],
  "coverageMap": [
    { "pdfFile": "os_slides.pdf", "pageRange": "tr. 1–15", "topic": "Tiến trình & PCB", "lessonId": "01-process", "sectionId": "sec-pcb" }
  ],
  "lessonOrder": ["01-process"]
}
```

## 2. `lessons/<lessonId>.json`
```json
{
  "id": "01-process",
  "courseId": "int2214-os",
  "title": "Bài 1: Tiến trình & Điều phối CPU",
  "summary": "Tóm tắt bài học.",
  "estimatedMinutes": 35,
  "objectives": ["Mục tiêu 1"],
  "sections": [
    {
      "id": "sec-pcb",
      "title": "1.1. Trạng thái tiến trình & PCB",
      "conceptTags": ["process", "pcb"],
      "blocks": [
        {
          "id": "b1",
          "sourceType": "slide",
          "slidePages": "tr. 1–8",
          "sourceFile": "os_slides.pdf",
          "markdown": "Nội dung chuẩn từ slide (hỗ trợ LaTeX `$...$`, `$$...$$`, bảng, code)."
        },
        {
          "id": "b2",
          "sourceType": "university_reference",
          "referenceIds": ["ref-ostep"],
          "markdown": "Giải thích sâu và ví dụ mở rộng từ nguồn chuẩn đại học."
        }
      ],
      "diagrams": [
        { "id": "d1", "title": "Sơ đồ trạng thái", "kind": "mermaid", "sourceType": "slide", "code": "stateDiagram-v2\n  New --> Ready", "caption": "Chú thích" },
        {
          "id": "d2",
          "title": "Minh họa hình học (Dark-Mode Inline SVG 2 cột)",
          "kind": "svg",
          "sourceType": "slide",
          "panels": [
            { "title": "Trường hợp A", "svg": "<svg viewBox=\"0 0 380 240\" xmlns=\"http://www.w3.org/2000/svg\">...</svg>" },
            { "title": "Trường hợp B", "svg": "<svg viewBox=\"0 0 380 240\" xmlns=\"http://www.w3.org/2000/svg\">...</svg>" }
          ],
          "caption": "Chú thích ngắn gọn hiển thị ở thanh footer của thẻ"
        },
        { "id": "d3", "title": "Hình minh họa từ file", "kind": "image", "sourceType": "university_reference", "assetPath": "process-memory.svg", "caption": "Lưu tại assets/process-memory.svg (bắt buộc nền tối/trong suốt)" }
      ],
      "examTips": ["Mẹo tránh bẫy đi thi UET"],
      "activeRecall": [
        { "id": "ar1", "question": "Câu hỏi kiểm tra hiểu?", "hint": "Gợi ý", "answerMarkdown": "Đáp án chi tiết", "conceptTags": ["process"] }
      ]
    }
  ]
}
```

## 3. `exams/<examId>.json`
```json
{
  "id": "01-midterm",
  "courseId": "int2214-os",
  "title": "Đề luyện tập chuẩn UET — INT2214",
  "durationMinutes": 90,
  "examStyle": "closed_book",
  "totalPoints": 10.0,
  "description": "Mô tả phạm vi đề thi.",
  "questions": [
    {
      "id": "q1",
      "number": 1,
      "type": "mcq",
      "difficulty": "foundation",
      "points": 1.0,
      "conceptTags": ["process"],
      "relatedLessonId": "01-process",
      "relatedSectionId": "sec-pcb",
      "promptMarkdown": "Đề bài câu hỏi...",
      "options": [{ "id": "a", "text": "Lựa chọn A" }, { "id": "b", "text": "Lựa chọn B" }],
      "correctOptionId": "a",
      "solutionMarkdown": "Giải thích chi tiết...",
      "rubric": [{ "id": "q1-r1", "criterion": "Chọn đúng đáp án A", "points": 1.0 }]
    }
  ]
}
```

## Quy tắc kiểm định bắt buộc (`python scripts/validate_content.py`)
1. `sourceType == "slide"` **bắt buộc** có `slidePages` khác rỗng.
2. `sourceType == "university_reference"` **bắt buộc** có `referenceIds` không rỗng và mọi ID đều tồn tại trong `course.references`.
3. Mọi `diagram` kiểu `"image"` phải trỏ tới file có thật trong `content/courses/<courseId>/assets/`.
4. Mọi mục trong `coverageMap` phải trỏ tới `lessonId` và `sectionId` tồn tại.
5. Trong mỗi câu hỏi của đề thi: tổng `rubric[].points` phải bằng đúng `question.points` (sai số $\le 10^{-6}$).
6. Trong mỗi đề thi: tổng `questions[].points` phải bằng đúng `exam.totalPoints` (`10.0`).
