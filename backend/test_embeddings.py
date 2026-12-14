from google import genai
from dotenv import load_dotenv
import os

load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")

print("API key loaded:", bool(api_key))

client = genai.Client(api_key=api_key)

text = "What is Retrieval Augmented Generation?"

print("Creating embedding...")

result = client.models.embed_content(
    model="gemini-embedding-2",
    contents=text
)

embedding = result.embeddings[0].values

print("\nText:")
print(text)

print("\nVector dimensions:")
print(len(embedding))

print("\nFirst 10 vector values:")
print(embedding[:10])