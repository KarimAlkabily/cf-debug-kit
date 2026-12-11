#include <bits/stdc++.h>
using namespace std;
int main() {
    int n;
    if (!(cin >> n)) return 0;
    long long mx = 0;              // bug: assumes the answer is never negative
    for (int i = 0; i < n; i++) {
        long long x;
        cin >> x;
        if (x > mx) mx = x;
    }
    cout << mx << "\n";
    return 0;
}
