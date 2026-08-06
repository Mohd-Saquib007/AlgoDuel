#include <bits/stdc++.h>
using namespace std;

class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        
        unordered_map<int, int> mp; // Stores value -> index mapping
        
        for (int i = 0; i < nums.size(); ++i) {
            int complement = target - nums[i];
            
            // Check if complement already exists in map
            if (mp.find(complement) != mp.end()) {
                return {mp[complement], i};
            }
            
            // Store current value with its index
            mp[nums[i]] = i;
        }
        
        return {};
    }
};