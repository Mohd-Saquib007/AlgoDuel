/**
 * Universal Multi-Language Code Harness Generator
 * Wraps user class solutions inside language-specific I/O drivers
 * Handles labelled parameters ("nums = [2,7,11,15], target = 9")
 * AND raw unlabelled test cases ("[2,7,11,15]\n9" or "()[]{}")
 */

const splitTopLevelParams = (value = "") => {
  const parts = [];
  let current = "";
  let depth = 0;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === '<') depth += 1;
    else if (ch === '>') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
};

const normalizeParam = (rawParam) => {
  const trimmed = (rawParam || "").trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^(.*?)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:=.*)?$/);
  if (!match) {
    return { name: trimmed, type: "string" };
  }
  const [, typeToken, paramName] = match;
  const type = typeToken
    .replace(/\bconst\b/g, "")
    .replace(/[&*]/g, "")
    .trim();
  return { name: paramName, type: type || "string" };
};

const inferHarnessConfigFromSource = (language, sourceCode) => {
  const code = (sourceCode || "").trim();
  if (!code) return null;

  switch (language.toLowerCase()) {
    case "cpp": {
      const methodMatch = code.match(/class\s+Solution\b[\s\S]*?([A-Za-z_:<>\s*&]+)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:const)?\s*(?:\{|;)/m);
      if (!methodMatch) return null;
      const [, returnType, functionName, rawParams] = methodMatch;
      const params = splitTopLevelParams(rawParams)
        .map(normalizeParam)
        .filter(Boolean);
      return { returnType: returnType.trim(), functionName, params };
    }
    case "java": {
      const methodMatch = code.match(/class\s+Solution\b[\s\S]*?(?:public|protected|private)?\s+(?:static\s+)?([A-Za-z0-9_<>{}\[\]\.\s]+)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:throws\s+[A-Za-z0-9_,\s]+)?\s*\{/m);
      if (!methodMatch) return null;
      const [, returnType, functionName, rawParams] = methodMatch;
      const params = splitTopLevelParams(rawParams)
        .map(normalizeParam)
        .filter(Boolean);
      return { returnType: returnType.trim(), functionName, params };
    }
    case "python": case "py": case "python3": {
      const methodMatch = code.match(/class\s+Solution\b[\s\S]*?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/m);
      if (!methodMatch) return null;
      const [, functionName, rawParams] = methodMatch;
      const params = splitTopLevelParams(rawParams)
        .filter((param) => param && param !== "self")
        .map((param) => ({ name: param.trim(), type: "any" }));
      return { functionName, params };
    }
    case "javascript": case "js": {
      const methodMatch = code.match(/class\s+Solution\b[\s\S]*?([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/m) || code.match(/function\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/m);
      if (!methodMatch) return null;
      const [, functionName, rawParams] = methodMatch;
      const params = splitTopLevelParams(rawParams)
        .filter(Boolean)
        .map((param) => ({ name: param.trim(), type: "any" }));
      return { functionName, params };
    }
    default:
      return null;
  }
};

// =============================================================================
// 1. C++ UNIVERSAL HARNESS GENERATOR
// =============================================================================
const generateCppHarness = (userSolutionCode, problemDoc) => {
  const harnessConfig = problemDoc?.harnessConfig || inferHarnessConfigFromSource("cpp", userSolutionCode);
  if (!harnessConfig) {
    const fallback = (userSolutionCode || "").trim();
    if (!fallback) return userSolutionCode;
    return `${fallback}\n\nint main() { return 0; }`;
  }
  const { returnType, functionName, params } = harnessConfig;
  const trimmedSource = (userSolutionCode || "").trim().replace(/\r\n/g, "\n");

  const globalHeaders = `#include <iostream>
#include <vector>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <map>
#include <queue>
#include <deque>
#include <stack>
#include <set>
#include <sstream>
#include <algorithm>
#include <cctype>
#include <cmath>
#include <climits>
#include <numeric>
#include <functional>
#include <bitset>
using namespace std;

// Data Structures
struct ListNode {
    int val;
    ListNode *next;
    ListNode() : val(0), next(nullptr) {}
    ListNode(int x) : val(x), next(nullptr) {}
    ListNode(int x, ListNode *next) : val(x), next(next) {}
};

struct TreeNode {
    int val;
    TreeNode *left;
    TreeNode *right;
    TreeNode() : val(0), left(nullptr), right(nullptr) {}
    TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
    TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {}
};

// -----------------------------------------------------------------------
// Name-Keyed + Positional Fallback Input Engine
// -----------------------------------------------------------------------
static unordered_map<string, string> __inputMap;
static vector<string> __positionalLines;
static bool __inputParsed = false;

static string __trim(const string &s) {
    size_t first = s.find_first_not_of(" \\t\\r\\n");
    if (first == string::npos) return "";
    size_t last = s.find_last_not_of(" \\t\\r\\n");
    return s.substr(first, last - first + 1);
}

static vector<string> __splitTopLevel(const string &raw) {
    vector<string> segments;
    string current;
    int depth = 0;
    bool inQuotes = false;
    for (char c : raw) {
        if (c == '"') { inQuotes = !inQuotes; current += c; }
        else if (inQuotes) { current += c; }
        else if (c == '[') { depth++; current += c; }
        else if (c == ']') { depth--; current += c; }
        else if ((c == ',' || c == '\\n') && depth <= 0) {
            segments.push_back(current);
            current.clear();
        } else {
            current += c;
        }
    }
    if (!__trim(current).empty()) segments.push_back(current);
    return segments;
}

static void ensureInputsParsed() {
    if (__inputParsed) return;
    string raw((istreambuf_iterator<char>(cin)), istreambuf_iterator<char>());
    for (const string &seg : __splitTopLevel(raw)) {
        string s = __trim(seg);
        if (s.empty()) continue;
        __positionalLines.push_back(s);
        size_t eqPos = s.find('=');
        if (eqPos != string::npos) {
            string key = __trim(s.substr(0, eqPos));
            string val = __trim(s.substr(eqPos + 1));
            __inputMap[key] = val;
        }
    }
    __inputParsed = true;
}

static string getRaw(const string &key, size_t index) {
    ensureInputsParsed();
    auto it = __inputMap.find(key);
    if (it != __inputMap.end()) return it->second;
    if (index < __positionalLines.size()) {
        string s = __positionalLines[index];
        size_t eqPos = s.find('=');
        return (eqPos != string::npos) ? __trim(s.substr(eqPos + 1)) : s;
    }
    return "";
}

int parseIntVal(const string &raw) {
    if (raw.empty()) return 0;
    stringstream ss(raw);
    int val = 0;
    ss >> val;
    return val;
}

bool parseBoolVal(const string &raw) {
    string s = raw;
    for (char &c : s) c = tolower(c);
    return (s.find("true") != string::npos || s.find('1') != string::npos);
}

string parseStringVal(const string &raw) {
    string clean = "";
    for (char c : raw) {
        if (c != '"' && c != '\\'') clean += c;
    }
    return __trim(clean);
}

vector<int> parseVectorIntVal(const string &raw) {
    string line = raw;
    for (char &c : line) {
        if (c == '[' || c == ']' || c == ',') c = ' ';
    }
    stringstream ss(line);
    vector<int> res;
    int val;
    while (ss >> val) res.push_back(val);
    return res;
}

vector<char> parseVectorCharVal(const string &raw) {
    // Expects a JSON-style array of single-char strings, e.g. ["h","e","l","l","o"]
    vector<char> res;
    bool insideQuote = false;
    for (size_t i = 0; i < raw.size(); ++i) {
        char c = raw[i];
        if (c == '"') { insideQuote = !insideQuote; continue; }
        if (insideQuote) res.push_back(c);
    }
    return res;
}

vector<vector<int>> parseVectorVectorIntVal(const string &raw) {
    vector<vector<int>> matrix;
    vector<int> currRow;
    string numStr = "";
    int depth = 0;

    // Depth-tracked (not a flat inside/outside flag) so an empty inner row
    // ("[[]]", e.g. a graph node with zero neighbors) is correctly captured
    // as one empty row, while a genuinely empty outer array ("[]") stays
    // zero rows — a flat boolean can't tell those two cases apart.
    for (char c : raw) {
        if (c == '[') {
            depth++;
            if (depth == 2) currRow.clear();
        } else if (c == ']') {
            if (depth == 2) {
                if (!numStr.empty()) {
                    currRow.push_back(stoi(numStr));
                    numStr = "";
                }
                matrix.push_back(currRow);
            }
            depth--;
        } else if (c == ',') {
            if (!numStr.empty()) {
                currRow.push_back(stoi(numStr));
                numStr = "";
            }
        } else if (isdigit(c) || c == '-') {
            numStr += c;
        }
    }
    return matrix;
}

ListNode* buildList(const vector<int>& nums) {
    if (nums.empty()) return nullptr;
    ListNode* head = new ListNode(nums[0]);
    ListNode* curr = head;
    for (size_t i = 1; i < nums.size(); ++i) {
        curr->next = new ListNode(nums[i]);
        curr = curr->next;
    }
    return head;
}

ListNode* parseListNodeVal(const string &raw) {
    return buildList(parseVectorIntVal(raw));
}

TreeNode* buildTree(const vector<int>& nums) {
    if (nums.empty() || nums[0] == -999) return nullptr;
    TreeNode* root = new TreeNode(nums[0]);
    queue<TreeNode*> q;
    q.push(root);
    size_t i = 1;
    while (!q.empty() && i < nums.size()) {
        TreeNode* curr = q.front(); q.pop();
        if (i < nums.size() && nums[i] != -999) {
            curr->left = new TreeNode(nums[i]);
            q.push(curr->left);
        }
        i++;
        if (i < nums.size() && nums[i] != -999) {
            curr->right = new TreeNode(nums[i]);
            q.push(curr->right);
        }
        i++;
    }
    return root;
}

TreeNode* parseTreeNodeVal(const string &raw) {
    return buildTree(parseVectorIntVal(raw));
}

// Graph adjacency list format (1-indexed, LeetCode-style):
// [[2,4],[1,3],[2,4],[1,3]] means node 1 connects to 2,4; node 2 to 1,3; etc.
struct Node {
    int val;
    vector<Node*> neighbors;
    Node() : val(0) {}
    Node(int _val) : val(_val) {}
    Node(int _val, vector<Node*> _neighbors) : val(_val), neighbors(_neighbors) {}
};

Node* buildGraph(const vector<vector<int>>& adj) {
    if (adj.empty()) return nullptr;
    int n = (int)adj.size();
    vector<Node*> nodes(n + 1, nullptr);
    for (int i = 1; i <= n; i++) nodes[i] = new Node(i);
    for (int i = 1; i <= n; i++) {
        for (int nb : adj[i - 1]) nodes[i]->neighbors.push_back(nodes[nb]);
    }
    return nodes[1];
}

Node* parseNodeVal(const string &raw) {
    return buildGraph(parseVectorVectorIntVal(raw));
}\n\n`;

  let paramDecls = "", streamInputs = "", functionArgs = [];

  params.forEach((param, idx) => {
    functionArgs.push(param.name);
    paramDecls += `    ${param.type} ${param.name};\n`;

    const rawExpr = `getRaw("${param.name}", ${idx})`;
    if (param.type === "TreeNode*") {
      streamInputs += `    ${param.name} = parseTreeNodeVal(${rawExpr});\n`;
    } else if (param.type === "ListNode*") {
      streamInputs += `    ${param.name} = parseListNodeVal(${rawExpr});\n`;
    } else if (param.type === "Node*") {
      streamInputs += `    ${param.name} = parseNodeVal(${rawExpr});\n`;
    } else if (param.type.startsWith("vector<vector")) {
      streamInputs += `    ${param.name} = parseVectorVectorIntVal(${rawExpr});\n`;
    } else if (param.type === "vector<char>") {
      streamInputs += `    ${param.name} = parseVectorCharVal(${rawExpr});\n`;
    } else if (param.type.startsWith("vector")) {
      streamInputs += `    ${param.name} = parseVectorIntVal(${rawExpr});\n`;
    } else if (param.type === "int") {
      streamInputs += `    ${param.name} = parseIntVal(${rawExpr});\n`;
    } else if (param.type === "bool") {
      streamInputs += `    ${param.name} = parseBoolVal(${rawExpr});\n`;
    } else if (param.type === "string" || param.type === "std::string") {
      streamInputs += `    ${param.name} = parseStringVal(${rawExpr});\n`;
    } else {
      streamInputs += `    { stringstream __ss(${rawExpr}); __ss >> ${param.name}; }\n`;
    }
  });

  let functionInvocation = "";
  let outputFormatter = "";

  if (returnType === "void") {
    const primaryParam = params[0].name;
    const primaryIsCharVec = params[0].type === "vector<char>";
    functionInvocation = `sol.${functionName}(${functionArgs.join(", ")});`;
    outputFormatter = primaryIsCharVec
      ? `    cout << "[";\n    for (size_t i = 0; i < ${primaryParam}.size(); ++i) { if (i > 0) cout << ","; cout << "\\"" << ${primaryParam}[i] << "\\""; }\n    cout << "]";\n`
      : `    cout << "[";\n    for (size_t i = 0; i < ${primaryParam}.size(); ++i) { if (i > 0) cout << ","; cout << ${primaryParam}[i]; }\n    cout << "]";\n`;
  } else {
    functionInvocation = `${returnType} result = sol.${functionName}(${functionArgs.join(", ")});`;
    if (returnType === "ListNode*") {
      outputFormatter = `    cout << "["; ListNode* curr = result; bool first = true;\n    while(curr){ if(!first) cout << ","; cout << curr->val; first = false; curr = curr->next; }\n    cout << "]";\n`;
    } else if (returnType === "TreeNode*") {
      outputFormatter = `    cout << "["; if (result) { queue<TreeNode*> q; q.push(result); vector<string> nds; while(!q.empty()){ TreeNode* c = q.front(); q.pop(); if(c){ nds.push_back(to_string(c->val)); q.push(c->left); q.push(c->right); } else nds.push_back("null"); } while(!nds.empty() && nds.back()=="null") nds.pop_back(); for(size_t i=0; i<nds.size(); ++i){ if(i>0) cout << ","; cout << nds[i]; } } cout << "]";\n`;
    } else if (returnType === "Node*") {
      outputFormatter = `    cout << "["; if (result) { map<int, vector<int>> adjOut; map<Node*, bool> visited; queue<Node*> q; q.push(result); visited[result] = true; int maxVal = result->val; while(!q.empty()){ Node* cur = q.front(); q.pop(); vector<int> nbVals; for (Node* nb : cur->neighbors) { nbVals.push_back(nb->val); if (nb->val > maxVal) maxVal = nb->val; if (!visited[nb]) { visited[nb] = true; q.push(nb); } } adjOut[cur->val] = nbVals; } for (int i = 1; i <= maxVal; ++i) { if (i > 1) cout << ","; cout << "["; auto &nbs = adjOut[i]; for (size_t j = 0; j < nbs.size(); ++j) { if (j > 0) cout << ","; cout << nbs[j]; } cout << "]"; } } cout << "]";\n`;
    } else if (returnType.startsWith("vector<vector")) {
      outputFormatter = `    cout << "["; for(size_t i=0; i<result.size(); ++i){ if(i>0) cout << ","; cout << "["; for(size_t j=0; j<result[i].size(); ++j){ if(j>0) cout << ","; cout << result[i][j]; } cout << "]"; } cout << "]";\n`;
    } else if (returnType.startsWith("vector")) {
      outputFormatter = `    cout << "["; for(size_t i=0; i<result.size(); ++i){ if(i>0) cout << ","; cout << result[i]; } cout << "]";\n`;
    } else if (returnType === "bool") {
      outputFormatter = `    cout << (result ? "true" : "false");\n`;
    } else {
      outputFormatter = `    cout << result;\n`;
    }
  }

  return `${globalHeaders}${trimmedSource}\n\nint main() {\n    ios_base::sync_with_stdio(false);\n    cin.tie(NULL);\n${paramDecls}${streamInputs}    Solution sol;\n    ${functionInvocation}\n${outputFormatter}    return 0;\n}`;
};

// =============================================================================
// 2. PYTHON 3 UNIVERSAL HARNESS GENERATOR
// =============================================================================
const generatePythonHarness = (sourceCode, problemDoc) => {
  const harnessConfig = problemDoc?.harnessConfig || inferHarnessConfigFromSource("python", sourceCode);
  if (!harnessConfig) {
    return `${sourceCode}\n\nif __name__ == '__main__':\n    pass`;
  }
  const { returnType, functionName, params } = harnessConfig;
  const paramNamesJson = JSON.stringify((params || []).map((p) => p.name));
  const paramTypesJson = JSON.stringify((params || []).map((p) => p.type || "any"));
  const returnTypeJson = JSON.stringify(returnType || "");

  return `import sys, json, re
from collections import deque

class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

class Node:
    def __init__(self, val=0, neighbors=None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []

def __build_list(vals):
    head = tail = None
    for v in vals:
        node = ListNode(v)
        if head is None:
            head = tail = node
        else:
            tail.next = node
            tail = node
    return head

def __build_tree(vals):
    if not vals or vals[0] is None:
        return None
    root = TreeNode(vals[0])
    q = deque([root])
    i = 1
    n = len(vals)
    while q and i < n:
        cur = q.popleft()
        if i < n and vals[i] is not None:
            cur.left = TreeNode(vals[i])
            q.append(cur.left)
        i += 1
        if i < n and vals[i] is not None:
            cur.right = TreeNode(vals[i])
            q.append(cur.right)
        i += 1
    return root

def __build_graph(adj):
    if not adj:
        return None
    n = len(adj)
    nodes = [None] + [Node(i) for i in range(1, n + 1)]
    for i in range(1, n + 1):
        nodes[i].neighbors = [nodes[nb] for nb in adj[i - 1]]
    return nodes[1]

def __serialize_list(node):
    vals = []
    while node:
        vals.append(node.val)
        node = node.next
    return vals

def __serialize_tree(root):
    if not root:
        return []
    vals = []
    q = deque([root])
    while q:
        node = q.popleft()
        if node:
            vals.append(node.val)
            q.append(node.left)
            q.append(node.right)
        else:
            vals.append(None)
    while vals and vals[-1] is None:
        vals.pop()
    return vals

def __serialize_graph(start):
    if not start:
        return []
    visited = {id(start)}
    order_adj = {}
    max_val = start.val
    q = deque([start])
    while q:
        cur = q.popleft()
        nbs = []
        for nb in cur.neighbors:
            nbs.append(nb.val)
            if nb.val > max_val:
                max_val = nb.val
            if id(nb) not in visited:
                visited.add(id(nb))
                q.append(nb)
        order_adj[cur.val] = nbs
    return [order_adj.get(i, []) for i in range(1, max_val + 1)]

${sourceCode}

if __name__ == "__main__":
    raw_data = sys.stdin.read().strip()
    if not raw_data:
        sys.exit(0)

    def split_top_level(raw):
        segments, current, depth = [], [], 0
        for ch in raw:
            if ch == '[':
                depth += 1
                current.append(ch)
            elif ch == ']':
                depth -= 1
                current.append(ch)
            elif ch in (',', '\\n') and depth <= 0:
                segments.append(''.join(current))
                current = []
            else:
                current.append(ch)
        if ''.join(current).strip():
            segments.append(''.join(current))
        return segments

    input_map = {}
    positional_lines = []
    for seg in split_top_level(raw_data):
        seg = seg.strip()
        if not seg:
            continue
        positional_lines.append(seg)
        m = re.match(r'^([a-zA-Z_]\\w*)\\s*=\\s*(.*)$', seg, re.DOTALL)
        if m:
            input_map[m.group(1)] = m.group(2).strip()

    param_names = ${paramNamesJson}
    param_types = ${paramTypesJson}
    return_type = ${returnTypeJson}
    args = []
    for idx, name in enumerate(param_names):
        raw = input_map.get(name, "")
        if not raw and idx < len(positional_lines):
            line = positional_lines[idx]
            m = re.match(r'^([a-zA-Z_]\\w*)\\s*=\\s*(.*)$', line, re.DOTALL)
            raw = m.group(2).strip() if m else line

        try:
            parsed = json.loads(raw)
        except Exception:
            if raw.lower() == "true":
                parsed = True
            elif raw.lower() == "false":
                parsed = False
            else:
                try:
                    parsed = int(raw)
                except Exception:
                    parsed = raw.strip('"\\'')

        ptype = param_types[idx] if idx < len(param_types) else None
        if ptype == "ListNode*":
            parsed = __build_list(parsed)
        elif ptype == "TreeNode*":
            parsed = __build_tree(parsed)
        elif ptype == "Node*":
            parsed = __build_graph(parsed)

        args.append(parsed)

    sol = Solution()
    res = sol.${functionName}(*args)

    if return_type == "ListNode*":
        print(json.dumps(__serialize_list(res), separators=(',', ':')))
    elif return_type == "TreeNode*":
        print(json.dumps(__serialize_tree(res), separators=(',', ':')))
    elif return_type == "Node*":
        print(json.dumps(__serialize_graph(res), separators=(',', ':')))
    elif return_type == "void":
        print(json.dumps(args[0], separators=(',', ':')))
    elif res is None:
        print(json.dumps(args[0], separators=(',', ':')))
    elif isinstance(res, bool):
        print("true" if res else "false")
    elif isinstance(res, (list, dict)):
        print(json.dumps(res, separators=(',', ':')))
    else:
        print(res)
`;
};

// =============================================================================
// 3. JAVASCRIPT (NODE.JS) UNIVERSAL HARNESS GENERATOR
// =============================================================================
const generateJSHarness = (sourceCode, problemDoc) => {
  const harnessConfig = problemDoc?.harnessConfig || inferHarnessConfigFromSource("javascript", sourceCode);
  if (!harnessConfig) {
    return `${sourceCode}\n\nif (require.main === module) {}`;
  }
  const { returnType, functionName, params } = harnessConfig;
  const paramNamesJson = JSON.stringify((params || []).map((p) => p.name));
  const paramTypesJson = JSON.stringify((params || []).map((p) => p.type || "any"));
  const returnTypeJson = JSON.stringify(returnType || "");

  return `const fs = require('fs');

class ListNode {
  constructor(val, next) {
    this.val = val === undefined ? 0 : val;
    this.next = next === undefined ? null : next;
  }
}

class TreeNode {
  constructor(val, left, right) {
    this.val = val === undefined ? 0 : val;
    this.left = left === undefined ? null : left;
    this.right = right === undefined ? null : right;
  }
}

class Node {
  constructor(val, neighbors) {
    this.val = val === undefined ? 0 : val;
    this.neighbors = neighbors === undefined ? [] : neighbors;
  }
}

function __buildList(vals) {
  let head = null, tail = null;
  for (const v of vals || []) {
    const node = new ListNode(v);
    if (!head) { head = tail = node; } else { tail.next = node; tail = node; }
  }
  return head;
}

function __buildTree(vals) {
  if (!vals || !vals.length || vals[0] === null) return null;
  const root = new TreeNode(vals[0]);
  const q = [root];
  let i = 1;
  while (q.length && i < vals.length) {
    const cur = q.shift();
    if (i < vals.length && vals[i] !== null) { cur.left = new TreeNode(vals[i]); q.push(cur.left); }
    i++;
    if (i < vals.length && vals[i] !== null) { cur.right = new TreeNode(vals[i]); q.push(cur.right); }
    i++;
  }
  return root;
}

function __buildGraph(adj) {
  if (!adj || !adj.length) return null;
  const n = adj.length;
  const nodes = [null];
  for (let i = 1; i <= n; i++) nodes.push(new Node(i));
  for (let i = 1; i <= n; i++) nodes[i].neighbors = adj[i - 1].map((nb) => nodes[nb]);
  return nodes[1];
}

function __serializeList(node) {
  const vals = [];
  while (node) { vals.push(node.val); node = node.next; }
  return vals;
}

function __serializeTree(root) {
  if (!root) return [];
  const vals = [];
  const q = [root];
  while (q.length) {
    const node = q.shift();
    if (node) { vals.push(node.val); q.push(node.left); q.push(node.right); }
    else vals.push(null);
  }
  while (vals.length && vals[vals.length - 1] === null) vals.pop();
  return vals;
}

function __serializeGraph(start) {
  if (!start) return [];
  const visited = new Set([start]);
  const adjOut = new Map();
  let maxVal = start.val;
  const q = [start];
  while (q.length) {
    const cur = q.shift();
    const nbs = [];
    for (const nb of cur.neighbors) {
      nbs.push(nb.val);
      if (nb.val > maxVal) maxVal = nb.val;
      if (!visited.has(nb)) { visited.add(nb); q.push(nb); }
    }
    adjOut.set(cur.val, nbs);
  }
  const out = [];
  for (let i = 1; i <= maxVal; i++) out.push(adjOut.get(i) || []);
  return out;
}

${sourceCode}

const rawInput = fs.readFileSync(0, 'utf-8').trim();
if (rawInput) {
  function splitTopLevel(raw) {
    const segments = [];
    let current = '';
    let depth = 0;
    for (const c of raw) {
      if (c === '[') { depth++; current += c; }
      else if (c === ']') { depth--; current += c; }
      else if ((c === ',' || c === '\\n') && depth <= 0) {
        segments.push(current);
        current = '';
      } else {
        current += c;
      }
    }
    if (current.trim()) segments.push(current);
    return segments;
  }

  const inputMap = {};
  const positionalLines = [];
  splitTopLevel(rawInput).forEach((seg) => {
    seg = seg.trim();
    if (!seg) return;
    positionalLines.push(seg);
    const m = seg.match(/^([a-zA-Z_]\\w*)\\s*=\\s*([\\s\\S]*)$/);
    if (m) inputMap[m[1]] = m[2].trim();
  });

  const paramNames = ${paramNamesJson};
  const paramTypes = ${paramTypesJson};
  const returnType = ${returnTypeJson};
  const args = paramNames.map((name, idx) => {
    let line = inputMap[name] ?? '';
    if (!line && idx < positionalLines.length) {
      const pos = positionalLines[idx];
      const m = pos.match(/^([a-zA-Z_]\\w*)\\s*=\\s*([\\s\\S]*)$/);
      line = m ? m[2].trim() : pos;
    }

    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch (e) {
      if (line.toLowerCase() === 'true') parsed = true;
      else if (line.toLowerCase() === 'false') parsed = false;
      else if (line !== '' && !isNaN(Number(line))) parsed = Number(line);
      else parsed = line.replace(/^["']|["']$/g, '');
    }

    const ptype = paramTypes[idx];
    if (ptype === 'ListNode*') return __buildList(parsed);
    if (ptype === 'TreeNode*') return __buildTree(parsed);
    if (ptype === 'Node*') return __buildGraph(parsed);
    return parsed;
  });

  const sol = new Solution();
  const res = sol.${functionName}(...args);

  if (returnType === 'ListNode*') {
    console.log(JSON.stringify(__serializeList(res)));
  } else if (returnType === 'TreeNode*') {
    console.log(JSON.stringify(__serializeTree(res)));
  } else if (returnType === 'Node*') {
    console.log(JSON.stringify(__serializeGraph(res)));
  } else if (returnType === 'void' || res === undefined) {
    console.log(JSON.stringify(args[0]));
  } else if (typeof res === 'boolean') {
    console.log(res ? 'true' : 'false');
  } else if (typeof res === 'object') {
    console.log(JSON.stringify(res));
  } else {
    console.log(res);
  }
}
`;
};

// =============================================================================
// 4. JAVA UNIVERSAL HARNESS GENERATOR
// =============================================================================
// Shared C++-style type vocabulary (stored once per problem in harnessConfig,
// reused verbatim across every language's generator) -> the Java type used
// to declare that parameter/return value.
const JAVA_TYPE_MAP = {
  "int": "int",
  "bool": "boolean",
  "string": "String",
  "std::string": "String",
  "vector<int>": "int[]",
  "vector<vector<int>>": "int[][]",
  "vector<char>": "char[]",
  "ListNode*": "ListNode",
  "TreeNode*": "TreeNode",
  "Node*": "Node",
};

function javaTypeFor(type) {
  return JAVA_TYPE_MAP[type] || "String";
}

const generateJavaHarness = (sourceCode, problemDoc) => {
  const harnessConfig = problemDoc?.harnessConfig || inferHarnessConfigFromSource("java", sourceCode);
  if (!harnessConfig) {
    return `public class Main {\n  public static void main(String[] args) {\n  }\n}\n\n${sourceCode}`;
  }
  const { returnType, functionName, params } = harnessConfig;

  let streamInputs = "";
  const args = [];

  params.forEach((param, idx) => {
    args.push(param.name);
    const javaType = javaTypeFor(param.type);
    streamInputs += `        String raw_${param.name} = inputMap.getOrDefault("${param.name}", "");\n`;
    streamInputs += `        if (raw_${param.name}.isEmpty() && ${idx} < positionalLines.size()) {\n`;
    streamInputs += `            String line = positionalLines.get(${idx});\n`;
    streamInputs += `            int eq = line.indexOf('=');\n`;
    streamInputs += `            raw_${param.name} = (eq != -1) ? line.substring(eq + 1).trim() : line;\n`;
    streamInputs += `        }\n`;

    if (param.type === "vector<vector<int>>") {
      streamInputs += `        int[][] ${param.name} = parseIntMatrix(raw_${param.name});\n`;
    } else if (param.type === "vector<int>") {
      streamInputs += `        int[] ${param.name} = parseIntArr(raw_${param.name});\n`;
    } else if (param.type === "vector<char>") {
      streamInputs += `        char[] ${param.name} = parseCharArr(raw_${param.name});\n`;
    } else if (param.type === "int") {
      streamInputs += `        int ${param.name} = parseIntVal(raw_${param.name});\n`;
    } else if (param.type === "bool") {
      streamInputs += `        boolean ${param.name} = parseBoolVal(raw_${param.name});\n`;
    } else if (param.type === "string" || param.type === "std::string") {
      streamInputs += `        String ${param.name} = parseStrVal(raw_${param.name});\n`;
    } else if (param.type === "ListNode*") {
      streamInputs += `        ListNode ${param.name} = buildList(parseIntArr(raw_${param.name}));\n`;
    } else if (param.type === "TreeNode*") {
      streamInputs += `        TreeNode ${param.name} = buildTree(raw_${param.name});\n`;
    } else if (param.type === "Node*") {
      streamInputs += `        Node ${param.name} = buildGraph(parseIntMatrix(raw_${param.name}));\n`;
    } else {
      streamInputs += `        String ${param.name} = raw_${param.name};\n`;
    }
  });

  let outputPrint;
  if (returnType === "ListNode*") {
    outputPrint = `System.out.print(serializeList(result));`;
  } else if (returnType === "TreeNode*") {
    outputPrint = `System.out.print(serializeTree(result));`;
  } else if (returnType === "Node*") {
    outputPrint = `System.out.print(serializeGraph(result));`;
  } else if (returnType === "vector<vector<int>>") {
    outputPrint = `System.out.print(serializeIntMatrix(result));`;
  } else if (returnType === "vector<int>") {
    outputPrint = `System.out.print(Arrays.toString(result).replaceAll(" ", ""));`;
  } else if (returnType === "vector<char>") {
    outputPrint = `StringBuilder __sb = new StringBuilder("["); for (int __i = 0; __i < result.length; __i++) { if (__i > 0) __sb.append(","); __sb.append('"').append(result[__i]).append('"'); } __sb.append("]"); System.out.print(__sb);`;
  } else if (returnType === "bool") {
    outputPrint = `System.out.print(result ? "true" : "false");`;
  } else if (returnType === "void") {
    const primaryParam = params[0]?.name || "result";
    const primaryType = params[0]?.type;
    outputPrint = primaryType === "vector<char>"
      ? `StringBuilder __sb = new StringBuilder("["); for (int __i = 0; __i < ${primaryParam}.length; __i++) { if (__i > 0) __sb.append(","); __sb.append('"').append(${primaryParam}[__i]).append('"'); } __sb.append("]"); System.out.print(__sb);`
      : `System.out.print(Arrays.toString(${primaryParam}).replaceAll(" ", ""));`;
  } else {
    outputPrint = `System.out.print(result);`;
  }

  const functionInvocation = returnType === "void"
    ? `sol.${functionName}(${args.join(", ")});`
    : `${javaTypeFor(returnType)} result = sol.${functionName}(${args.join(", ")});`;

  return `import java.util.*;
import java.io.*;

class ListNode {
    int val;
    ListNode next;
    ListNode() {}
    ListNode(int val) { this.val = val; }
    ListNode(int val, ListNode next) { this.val = val; this.next = next; }
}

class TreeNode {
    int val;
    TreeNode left;
    TreeNode right;
    TreeNode() {}
    TreeNode(int val) { this.val = val; }
    TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
}

class Node {
    int val;
    List<Node> neighbors;
    Node() { neighbors = new ArrayList<>(); }
    Node(int _val) { val = _val; neighbors = new ArrayList<>(); }
    Node(int _val, List<Node> _neighbors) { val = _val; neighbors = _neighbors; }
}

${sourceCode}

public class Main {

    static int[] parseIntArr(String raw) {
        String clean = raw.replaceAll("[\\\\[\\\\]]", " ").trim();
        List<Integer> list = new ArrayList<>();
        if (!clean.isEmpty()) {
            Scanner sc = new Scanner(clean);
            while (sc.hasNextInt()) list.add(sc.nextInt());
        }
        return list.stream().mapToInt(i -> i).toArray();
    }

    static int[][] parseIntMatrix(String raw) {
        List<int[]> rows = new ArrayList<>();
        List<Integer> curr = new ArrayList<>();
        StringBuilder num = new StringBuilder();
        boolean insideRow = false;
        for (char c : raw.toCharArray()) {
            if (c == '[') { insideRow = true; curr = new ArrayList<>(); }
            else if (c == ']') {
                if (insideRow) {
                    if (num.length() > 0) { curr.add(Integer.parseInt(num.toString())); num.setLength(0); }
                    if (!curr.isEmpty()) rows.add(curr.stream().mapToInt(i -> i).toArray());
                    insideRow = false;
                }
            } else if (c == ',') {
                if (num.length() > 0) { curr.add(Integer.parseInt(num.toString())); num.setLength(0); }
            } else if (Character.isDigit(c) || c == '-') {
                num.append(c);
            }
        }
        return rows.toArray(new int[0][]);
    }

    static char[] parseCharArr(String raw) {
        List<Character> chars = new ArrayList<>();
        boolean insideQuote = false;
        for (char c : raw.toCharArray()) {
            if (c == '"') { insideQuote = !insideQuote; continue; }
            if (insideQuote) chars.add(c);
        }
        char[] out = new char[chars.size()];
        for (int i = 0; i < out.length; i++) out[i] = chars.get(i);
        return out;
    }

    static int parseIntVal(String raw) {
        raw = raw.trim();
        return raw.isEmpty() ? 0 : Integer.parseInt(raw);
    }

    static boolean parseBoolVal(String raw) {
        return raw.trim().equalsIgnoreCase("true");
    }

    static String parseStrVal(String raw) {
        return raw.replaceAll("\\"", "").trim();
    }

    static ListNode buildList(int[] vals) {
        ListNode head = null, tail = null;
        for (int v : vals) {
            ListNode node = new ListNode(v);
            if (head == null) { head = node; tail = node; } else { tail.next = node; tail = node; }
        }
        return head;
    }

    static TreeNode buildTree(String raw) {
        int[] vals = parseIntArr(raw);
        if (vals.length == 0) return null;
        TreeNode root = new TreeNode(vals[0]);
        Queue<TreeNode> q = new LinkedList<>();
        q.add(root);
        int i = 1;
        while (!q.isEmpty() && i < vals.length) {
            TreeNode cur = q.poll();
            if (i < vals.length && vals[i] != -999) { cur.left = new TreeNode(vals[i]); q.add(cur.left); }
            i++;
            if (i < vals.length && vals[i] != -999) { cur.right = new TreeNode(vals[i]); q.add(cur.right); }
            i++;
        }
        return root;
    }

    static Node buildGraph(int[][] adj) {
        if (adj.length == 0) return null;
        int n = adj.length;
        Node[] nodes = new Node[n + 1];
        for (int i = 1; i <= n; i++) nodes[i] = new Node(i);
        for (int i = 1; i <= n; i++) {
            List<Node> nbs = new ArrayList<>();
            for (int nb : adj[i - 1]) nbs.add(nodes[nb]);
            nodes[i].neighbors = nbs;
        }
        return nodes[1];
    }

    static String serializeList(ListNode node) {
        StringBuilder sb = new StringBuilder("[");
        boolean first = true;
        while (node != null) {
            if (!first) sb.append(",");
            sb.append(node.val);
            first = false;
            node = node.next;
        }
        return sb.append("]").toString();
    }

    static String serializeTree(TreeNode root) {
        StringBuilder sb = new StringBuilder("[");
        if (root != null) {
            List<String> vals = new ArrayList<>();
            Queue<TreeNode> q = new LinkedList<>();
            q.add(root);
            while (!q.isEmpty()) {
                TreeNode c = q.poll();
                if (c != null) { vals.add(String.valueOf(c.val)); q.add(c.left); q.add(c.right); }
                else vals.add("null");
            }
            while (!vals.isEmpty() && vals.get(vals.size() - 1).equals("null")) vals.remove(vals.size() - 1);
            sb.append(String.join(",", vals));
        }
        return sb.append("]").toString();
    }

    static String serializeGraph(Node start) {
        StringBuilder sb = new StringBuilder("[");
        if (start != null) {
            Map<Integer, List<Integer>> adjOut = new HashMap<>();
            Set<Node> visited = new HashSet<>();
            visited.add(start);
            int maxVal = start.val;
            Queue<Node> q = new LinkedList<>();
            q.add(start);
            while (!q.isEmpty()) {
                Node cur = q.poll();
                List<Integer> nbs = new ArrayList<>();
                for (Node nb : cur.neighbors) {
                    nbs.add(nb.val);
                    if (nb.val > maxVal) maxVal = nb.val;
                    if (!visited.contains(nb)) { visited.add(nb); q.add(nb); }
                }
                adjOut.put(cur.val, nbs);
            }
            List<String> rows = new ArrayList<>();
            for (int i = 1; i <= maxVal; i++) {
                List<Integer> nbs = adjOut.getOrDefault(i, new ArrayList<>());
                rows.add("[" + nbs.stream().map(String::valueOf).reduce((a, b) -> a + "," + b).orElse("") + "]");
            }
            sb.append(String.join(",", rows));
        }
        return sb.append("]").toString();
    }

    static String serializeIntMatrix(int[][] mat) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < mat.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(Arrays.toString(mat[i]).replaceAll(" ", ""));
        }
        return sb.append("]").toString();
    }

    public static void main(String[] args) throws Exception {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        StringBuilder rawBuilder = new StringBuilder();
        int ch;
        while ((ch = br.read()) != -1) rawBuilder.append((char) ch);
        String raw = rawBuilder.toString();

        Map<String, String> inputMap = new HashMap<>();
        List<String> positionalLines = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        int depth = 0;
        for (char c : raw.toCharArray()) {
            if (c == '[') { depth++; current.append(c); }
            else if (c == ']') { depth--; current.append(c); }
            else if ((c == ',' || c == '\\n') && depth <= 0) {
                if (!current.toString().trim().isEmpty()) positionalLines.add(current.toString().trim());
                current = new StringBuilder();
            } else {
                current.append(c);
            }
        }
        if (!current.toString().trim().isEmpty()) positionalLines.add(current.toString().trim());

        for (String seg : positionalLines) {
            int eq = seg.indexOf('=');
            if (eq != -1) {
                inputMap.put(seg.substring(0, eq).trim(), seg.substring(eq + 1).trim());
            }
        }

${streamInputs}
        Solution sol = new Solution();
        ${functionInvocation}
        ${outputPrint}
    }
}
`;
};

// =============================================================================
// STDIN SERIALIZER ENGINE
// =============================================================================
const serializeStdin = (language, stdin, params = []) => {
  if (!stdin || typeof stdin !== "string") return "";
  return stdin.trim().replace(/\r\n/g, "\n");
};

// =============================================================================
// MASTER EXPORTS
// =============================================================================
const generateHarness = (language, sourceCode, problemDoc) => {
  if (!language) return sourceCode;
  switch (language.toLowerCase()) {
    case "cpp": case "c++":
      return generateCppHarness(sourceCode, problemDoc);
    case "python": case "py": case "python3":
      return generatePythonHarness(sourceCode, problemDoc);
    case "javascript": case "js":
      return generateJSHarness(sourceCode, problemDoc);
    case "java":
      return generateJavaHarness(sourceCode, problemDoc);
    default:
      return sourceCode;
  }
};

module.exports = {
  generateHarness,
  serializeStdin
};