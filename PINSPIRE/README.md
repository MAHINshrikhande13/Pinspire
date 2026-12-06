# Pinspire — How the Website Works (Simple Guide)

**Pinspire** is a Pinterest-style photo sharing website built to show how **Data Structures** power real social-media features.
Everything on the site is **100% real** — there are no fake users, no fake posts, and no dummy followers. Every account, photo pin, board, like, and follow is saved in a **PostgreSQL** database.

---

## How the Website Works (Step-by-Step)

1. **You Sign Up or Log In**
   - When you create an account, your username, email, and an encrypted password (using `bcrypt`) are saved in PostgreSQL.
   - When you log in, the server gives your browser a secure pass (a `JWT` token) so it remembers who you are.

2. **When the Server Starts**
   - The server reads your real data from PostgreSQL and loads **4 hand-written JavaScript Data Structures** into memory:
     - **Graph** (who follows whom)
     - **Max-Heap** (which pins should appear at the top of your Home Feed)
     - **Linked List** (the exact order of pins inside each Board)
     - **Trie** (all searchable words for instant search suggestions)
   - Whenever you create a pin, follow someone, or save to a board, **both** the Data Structure in memory and the PostgreSQL database are updated together.

---

## How Each Feature Works (In Simple Words)

### 1. Home Feed — Ranked by a **Max-Heap** (`ds/MaxHeap.js`)
- **What you see:** A Pinterest-style grid of uploaded pins.
- **How it works:** Instead of showing pins in random order, the server gives every pin a **score** based on:
  - How many times it was **saved**
  - How many **likes** it has
  - How **new (fresh)** it is
  - A **bonus boost** if you follow the person who posted it
- All pins go into a **Max-Heap** (a tree that always keeps the highest-scoring item at the very top). To build your feed, Pinspire simply pulls out the top pins one by one.
- **Try it:** Turn on **DS Mode: ON** at the top of the Home page to see the exact score on each pin!

### 2. Follow People & Connection Finder — Powered by a **Directed Graph** (`ds/Graph.js`)
- **What you see:** Follow/Unfollow buttons, Followers/Following lists, **"People You May Know"**, Mutual Followers, and the **"Connection Path Tool"**.
- **How it works:** Think of every user as a dot (vertex) and every "Follow" as a one-way arrow (`Alice -> Bob`).
  - **Mutual Followers:** Finds people who follow *both* you and the profile you are viewing.
  - **People You May Know:** Looks **2 steps away** ("friends of friends") using Breadth-First Search (BFS) and puts people with the most mutual connections first.
  - **Connection Path Tool:** Finds the shortest chain of follows connecting any two users (for example: `You -> Bob -> Charlie`).

### 3. Boards & Pin Reordering — Powered by a **Linked List** (`ds/LinkedList.js`)
- **What you see:** Clicking **Save** on any pin lets you put it into a **Board** (like "UI Ideas" or "Travel"). On the Board page, you can move pins **Up**, **Down**, **Reverse** the whole board, or **Remove** a pin.
- **How it works:** Each Board is stored as a **Singly Linked List**, where each saved pin points to the next pin (`HEAD -> Pin 1 -> Pin 2 -> NULL`).
  - Saving a pin adds a new node to the start (Head) or end (Tail).
  - Moving a pin Up or Down swaps the links between nodes and saves the new positions in PostgreSQL so the order stays the same even after restarting the server.

### 4. Instant Search Suggestions — Powered by a **Trie** (`ds/Trie.js`)
- **What you see:** As you type into the top search bar, a frosted-glass dropdown immediately suggests matching pin titles, tags, board names, and usernames, with the letters you typed highlighted.
- **How it works:** A **Trie** (prefix tree) stores words letter-by-letter (`g -> l -> a -> s -> s`). When you type `gl`, it walks straight down `g -> l` in milliseconds and lists every matching word below it—without scanning the whole database on every keystroke.
- Pressing **Enter** searches PostgreSQL and displays all matching pins, boards, and users on the Explore page.

### 5. DS Lab (`dslab.html`) — See the Data Structures Live!
- Open **DS Lab** from the left sidebar (the flask icon) to visually inspect everything happening behind the scenes:
  1. **Max-Heap Tree:** Watch the tree rearrange itself step-by-step when you click **Step: Extract Max**.
  2. **Linked List Diagram:** Pick any real board and animate inserting or deleting nodes.
  3. **Trie Viewer:** Type any prefix and watch the matching letter path light up.
  4. **Follow Graph:** See all users as circles and arrows, and highlight the shortest BFS path between two people.
  5. **Speed & Big-O Panel:** Compare how fast each operation actually ran on your real data (measured in milliseconds) alongside its theoretical Big-O speed.

---

## Quick Summary Table

| Feature | Data Structure Used | Why It's Used | Speed (Big-O) |
| :--- | :--- | :--- | :--- |
| **Follows, Suggestions & Paths** | Directed Graph | Models one-way follows & finds shortest paths via BFS | $O(1)$ follow · $O(V + E)$ path |
| **Home Feed Ranking** | Max-Heap | Always picks the highest-scoring pins first | $O(\log n)$ insert / extract |
| **Boards & Pin Order** | Singly Linked List | Keeps saved pins in custom order & easy to relink | $O(1)$ head/tail · $O(n)$ search |
| **Search Autocomplete** | Prefix Trie | Instant prefix matching as you type | $O(L)$ where $L$ = word length |

---

## How to Run the Website

1. **Install packages:**
   ```powershell
   npm install
   ```
2. **Create the PostgreSQL database and tables:**
   ```powershell
   createdb -U postgres pinspire
   psql -U postgres -d pinspire -f schema.sql
   ```
3. **Set up your `.env` file:**
   Copy `.env.example` to `.env` and fill in your PostgreSQL password (`DB_PASSWORD`), database name (`DB_NAME`), and `JWT_SECRET`.
4. **Start the server:**
   ```powershell
   npm start
   ```
5. **Open in your browser:**
   Go to **http://localhost:3000**, sign up for an account, upload your first pin, create boards, and explore **DS Lab**!

*(Optional)* Run the standalone data-structure tests anytime with:
```powershell
npm run test:ds
```
