from google import genai
from dotenv import load_dotenv
import os
import numpy as np

from documents import documents


# Load environment variables
load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")

client = genai.Client(api_key=api_key)

EMBEDDING_MODEL = "gemini-embedding-2"


# --------------------------------
# Create embedding
# --------------------------------

def create_embedding(text):

    result = client.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=text
    )

    return result.embeddings[0].values


# --------------------------------
# Create document embeddings
# --------------------------------

document_embeddings = []

for document in documents:

    embedding = create_embedding(document)

    document_embeddings.append(embedding)


# --------------------------------
# Cosine similarity
# --------------------------------

def cosine_similarity(vector1, vector2):

    vector1 = np.array(vector1)
    vector2 = np.array(vector2)

    similarity = np.dot(vector1, vector2) / (
        np.linalg.norm(vector1) *
        np.linalg.norm(vector2)
    )

    return similarity


# --------------------------------
# Search documents
# --------------------------------

def search_documents(
    query,
    top_k=3,
    threshold=0.65
):

    # Create embedding for user question

    query_embedding = create_embedding(query)

    similarities = []

    # Compare query with every document

    for i, document_embedding in enumerate(
        document_embeddings
    ):

        score = cosine_similarity(
            query_embedding,
            document_embedding
        )

        similarities.append(
            (score, documents[i])
        )

    # Sort highest similarity first

    similarities.sort(
        key=lambda x: x[0],
        reverse=True
    )

    # Apply similarity threshold

    filtered_results = [
        result
        for result in similarities
        if result[0] >= threshold
    ]

    # Return top results

    return filtered_results[:top_k]


# --------------------------------
# Test retrieval
# --------------------------------

if __name__ == "__main__":

    question = "What is RAG?"

    results = search_documents(
        question,
        top_k=3
    )

    print("\nQuestion:")
    print(question)

    print("\nRelevant documents:")

    if not results:

        print("No relevant documents found.")

    else:

        for score, document in results:

            print("\nSimilarity score:")
            print(score)

            print("\nDocument:")
            print(document)