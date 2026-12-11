"""A --checker for the tests in this folder.

The contract: read the candidate input on stdin, exit 0 when it still fails,
exit anything else when it passes. This problem asks for the maximum of a list
and the buggy solution clamps a negative maximum to 0, so "still fails" means
"every number is negative".
"""
import sys

data = sys.stdin.read().split()
if not data:
    sys.exit(1)
n = int(data[0])
nums = list(map(int, data[1:1 + n]))
if len(nums) < n or not nums:
    sys.exit(1)
sys.exit(0 if max(nums) < 0 else 1)
