"""A --gen program for the tests in this folder.

cfmin runs it with the seed as argv[1] (and in $CFMIN_SEED) and reads one test
case from stdout. This one prints a list of 1 to 4 numbers between -3 and 0,
which is small on purpose: the buggy solution assumes the maximum is never
negative, so a few dozen seeds are enough to break it.
"""
import random
import sys

seed = int(sys.argv[1]) if len(sys.argv) > 1 else 1
rnd = random.Random(seed)
n = rnd.randint(1, 4)
print(n)
print(" ".join(str(rnd.randint(-3, 0)) for _ in range(n)))
