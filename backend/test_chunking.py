from chunking import create_chunks


text = """
RAG stands for Retrieval-Augmented Generation.
RAG combines information retrieval with a large language model.
The retrieval system searches for relevant information.
The retrieved information is given to the language model.
The language model then generates an answer.
"""


chunks = create_chunks(text)

print("Number of chunks:", len(chunks))

for i, chunk in enumerate(chunks):

    print("\n--------------------")
    print("Chunk", i + 1)
    print("--------------------")
    print(chunk)