import json
from pathlib import Path

from pypdf import PdfReader
from openpyxl import load_workbook
from docx import Document


def extract_from_pdf(file_path):

    reader = PdfReader(file_path)

    text = []

    for page in reader.pages:

        page_text = page.extract_text()

        if page_text:
            text.append(page_text)

    return "\n".join(text)


def extract_from_json(file_path):

    with open(
        file_path,
        "r",
        encoding="utf-8"
    ) as file:

        data = json.load(file)

    return json.dumps(
        data,
        indent=2,
        ensure_ascii=False
    )


def extract_from_excel(file_path):

    workbook = load_workbook(
        file_path,
        data_only=True
    )

    text = []

    for sheet in workbook.worksheets:

        text.append(
            f"Sheet: {sheet.title}"
        )

        for row in sheet.iter_rows(
            values_only=True
        ):

            values = [
                str(value)
                for value in row
                if value is not None
            ]

            if values:
                text.append(
                    " | ".join(values)
                )

    return "\n".join(text)


def extract_from_docx(file_path):

    document = Document(file_path)

    paragraphs = []

    for paragraph in document.paragraphs:

        if paragraph.text.strip():
            paragraphs.append(
                paragraph.text
            )

    return "\n".join(paragraphs)


def extract_from_text(file_path):

    with open(
        file_path,
        "r",
        encoding="utf-8"
    ) as file:

        return file.read()


def extract_text(file_path):

    extension = Path(
        file_path
    ).suffix.lower()

    if extension == ".pdf":
        return extract_from_pdf(file_path)

    elif extension == ".json":
        return extract_from_json(file_path)

    elif extension in [".xlsx", ".xlsm"]:
        return extract_from_excel(file_path)

    elif extension == ".docx":
        return extract_from_docx(file_path)

    elif extension in [
        ".txt",
        ".md",
        ".csv"
    ]:
        return extract_from_text(file_path)

    else:
        raise ValueError(
            f"Unsupported file type: {extension}"
        )