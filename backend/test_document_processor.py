from document_processor import extract_text


file_path = "test.txt"

text = extract_text(file_path)

print("Extracted text:")
print(text)