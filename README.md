# PINSPIRE — Pinterest-Style Social Media Platform Powered by Data Structures

**Tagline:** Discover. Save. Connect.  
**Project:** Data Structures in Action — S.Y. B.Tech Computer Engineering

PINSPIRE is a full-stack, database-driven Pinterest-inspired social media platform where every core social-media feature is powered by a **manually implemented Data Structure** in plain JavaScript, synchronized with MySQL, and showcased interactively in the **DS Lab**.

---

## Feature → Data Structure → Big-O Complexity

| Feature | Data Structure | Key Operations | Time Complexity |
|---|---|---|---|
| **Follow System & Suggestions** | Directed Graph (`ds/Graph.js`) | `addUser`, `follow`, `unfollow`, `isFollowing` | `O(1)` |
| **Mutual Followers** | Directed Graph (`ds/Graph.js`) | `getMutualFollowers(a, b)` | `O(min(deg_in(a), deg_in(b)))` |
| **People You May Know & Path** | Directed Graph (`ds/Graph.js`) | `suggestConnections` (BFS depth 2), `shortestPath` (BFS) | `O(V + E)` |
| **Home Feed Ranking** | Array-based MaxHeap (`ds/MaxHeap.js`) | `insert`, `extractMax`, `heapifyUp`, `heapifyDown` | `O(log n)` |
| **Feed Top Peek** | Array-based MaxHeap (`ds/MaxHeap.js`) | `peek`, `size` | `O(1)` |
| **Board Saved Pins Order** | Singly LinkedList (`ds/LinkedList.js`) | `insertAtHead` | `O(1)` |
| **Board Reorder / Remove / Search** | Singly LinkedList (`ds/LinkedList.js`) | `insertAtTail`, `deleteByPinId`, `search`, `reverse`, `moveToPosition` | `O(n)` |
| **Search Autocomplete** | Prefix Trie (`ds/Trie.js`) | `insert`, `delete`, `search` | `O(L)` |
| **Prefix Matching** | Prefix Trie (`ds/Trie.js`) | `startsWith` | `O(P)` |
| **Autocomplete Suggestions** | Prefix Trie (`ds/Trie.js`) | `autocomplete(prefix, limit)` | `O(P + K)` |

---

## Tech Stack

- **Frontend:** HTML5, CSS3 (Glassmorphism + Dark Mode), Vanilla JavaScript
- **Backend:** Node.js, Express.js
- **Database:** MySQL (`mysql2/promise`)
- **Auth & Uploads:** `bcrypt`, `jsonwebtoken` (HttpOnly cookies), `multer` (`/public/uploads/`)
- **Data Structures:** 100% manual plain JavaScript in `/ds/` (zero external DS libraries, zero fake/seeded data)

---

## Setup & Installation

### 1. Install Dependencies
```powershell
npm install
```

### 2. Configure Environment (`.env`)
Verify [.env](.env) matches your local MySQL credentials:
```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=pinspire
JWT_SECRET=pinspire_dev_secret_change_in_production_2026
JWT_EXPIRES_IN=7d
NODE_ENV=development
```

### 3. Start MySQL & Import `schema.sql`
If using **XAMPP**:
1. Open **XAMPP Control Panel** and click **Start** on **MySQL**.
2. Import the empty schema:
   ```powershell
   Get-Content schema.sql -Raw | & "C:\xampp\mysql\bin\mysql.exe" -u root
   ```

### 4. Run the Application
```powershell
npm start
```
Open **`http://localhost:3000/signup.html`** in your browser to create your first real user!

---

## Running Data Structure Unit Tests

Each data structure has an independent Node.js test suite in `/tests/`:

```powershell
node tests/heap.test.js
node tests/linkedlist.test.js
node tests/trie.test.js
node tests/graph.test.js
```

---

## Application Pages

1. **Sign Up** (`/signup.html`)
2. **Log In** (`/login.html`)
3. **Home Feed** (`/index.html`) — Masonry grid ranked by `MaxHeap` + **DS Mode** score badges
4. **Pin Detail** (`/pin.html`) — Likes, tags, Save to Board, owner delete
5. **Create Pin** (`/create.html`) — Image upload via `multer`
6. **User Profile & Network** (`/profile.html`) — Followers, Following, Mutuals, BFS depth-2 suggestions, Shortest Path tool, Boards
7. **Board Detail** (`/board.html`) — Reorder & remove pins with live `LinkedList` pointer visualization
8. **Explore / Search** (`/explore.html`) — Debounced `Trie` autocomplete & search results
9. **Notifications** (`/notifications.html`) — Real follow & like activity from MySQL
10. **Messages** (`/messages.html`)
11. **Settings** (`/settings.html`) — Update bio & toggle theme
12. **DS Lab** (`/dslab.html`) — Interactive visualizations, `performance.now()` table, and complexity chart
