import sys
data = sys.stdin.read().split()
if not data:
    sys.exit(0)
n = int(data[0])
nums = list(map(int, data[1:1 + n]))
print(max(nums) if max(nums) > 0 else 0)   # same bug, in Python
