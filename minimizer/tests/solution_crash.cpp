#include <bits/stdc++.h>
using namespace std;
int main() {
    int n;
    if (!(cin >> n)) return 0;
    vector<int> a(n);
    for (int i = 0; i < n; i++) cin >> a[i];
    if (n >= 6) {                 // bug: out of bounds once there are 6 or more
        volatile int* p = nullptr;
        *p = 1;
    }
    cout << a[0] << "\n";
    return 0;
}
