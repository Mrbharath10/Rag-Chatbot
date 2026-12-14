import asyncio

async def task1():
    await asyncio.sleep(6)
    print("Task 1 finished")

async def task2():
    await asyncio.sleep(3)
    print("Task 2 finished")

async def main():
    await asyncio.gather(task1(), task2())

asyncio.run(main())