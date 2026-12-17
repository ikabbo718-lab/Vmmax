const API = "https://api.audius.co/v1";
const $ = id => document.getElementById(id);
const audio = $("audio");
let tab = "Home", genre = "For you", view = "Liked", openList = null, user = null, fb = null, queue = [], index = 0, shuffle = false, rate = 1, request = 0;
const empty = () => ({ likes: [], playlists: [], recent: [], downloads: [] });
let data = empty();
try {
  data = { ...data, ...JSON.parse(localStorage.getItem("vmmax")) };
  if (!localStorage.getItem("vmmax")) data.likes = JSON.parse(localStorage.getItem("sur-likes")) || [];
} catch {}
const slim = t => JSON.parse(JSON.stringify({ id: t.id, title: t.title, duration: t.duration, genre: t.genre, user: { id: t.user.id, name: t.user.name }, artwork: { "480x480": t.artwork?.["480x480"] }, is_downloadable: t.is_downloadable, is_download_gated: t.is_download_gated }));
function save() {
  try { localStorage.setItem("vmmax", JSON.stringify(data)); } catch {}
  if (user) fb.setDoc(fb.doc(fb.db, "users", user.uid), data).catch(() => $("msg").textContent = "Couldn’t sync. Your changes are saved on this device.");
}
const has = (list, t) => list.some(x => x.id === t.id);

async function load(path) {
  const res = await fetch(API + path + (path.includes("?") ? "&" : "?") + "app_name=sur");
  if (!res.ok) throw new Error();
  return (await res.json()).data.filter(t => t.is_streamable !== false);
}

function rows(box, list) {
  box.replaceChildren(...list.map((t, i) => {
    const b = document.createElement("button");
    b.className = "row";
    const img = document.createElement("img");
    img.src = t.artwork?.["480x480"] || "";
    img.alt = "";
    const text = document.createElement("span");
    text.textContent = t.title;
    const small = document.createElement("small");
    small.textContent = t.user.name;
    text.append(small);
    b.append(img, text);
    b.onclick = () => { queue = list; play(i); };
    return b;
  }));
}

function buttons(box, names, active, onPick) {
  box.replaceChildren(...names.map(name => {
    const b = document.createElement("button");
    b.textContent = name;
    b.className = name === active ? "on" : "";
    b.onclick = () => onPick(name);
    return b;
  }));
}

async function forYou() {
  const seen = [...data.recent, ...data.likes];
  const count = {};
  seen.forEach(t => t.genre && (count[t.genre] = (count[t.genre] || 0) + 1));
  const top = Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, 2);
  const lists = await Promise.all((top.length ? top : [""]).map(g => load("/tracks/trending?time=week" + (g ? "&genre=" + encodeURIComponent(g) : ""))));
  const unique = new Map(lists.flat().filter(t => !has(seen, t)).map(t => [t.id, t]));
  return [...unique.values()].slice(0, 30);
}

function library() {
  buttons($("chips"), ["Liked", "Playlists", "Recent", "Downloads"], view, n => { view = n; openList = null; render(); });
  $("heading").textContent = view;
  if (view === "Playlists") {
    const pl = data.playlists.find(p => p.id === openList);
    if (pl) {
      $("heading").textContent = pl.name;
      rows($("list"), pl.tracks);
      [...$("list").children].forEach((row, i) => row.after(action("Remove", () => { pl.tracks.splice(i, 1); save(); render(); })));
      $("list").prepend(action("Delete playlist", () => {
        if (!confirm("Delete this playlist?")) return;
        data.playlists = data.playlists.filter(p => p !== pl); openList = null; save(); render();
      }));
    } else {
      $("list").replaceChildren(
        action("New playlist", () => { if (newList()) render(); }),
        ...data.playlists.map(p => action(`${p.name} (${p.tracks.length})`, () => { openList = p.id; render(); })));
    }
    return;
  }
  const list = { Liked: data.likes, Recent: data.recent, Downloads: data.downloads }[view];
  rows($("list"), list);
  $("msg").textContent = list.length
    ? view === "Downloads" ? "Files are in your phone’s Downloads folder. Playing here needs internet." : ""
    : "Nothing here yet.";
}

function action(label, fn) {
  const b = document.createElement("button");
  b.className = "row";
  b.textContent = label;
  b.onclick = fn;
  return b;
}

function newList() {
  const name = prompt("Playlist name")?.trim();
  if (!name) return;
  const pl = { id: Date.now().toString(36), name, tracks: [] };
  data.playlists.push(pl);
  save();
  return pl;
}

async function render() {
  const id = ++request;
  buttons($("tabs"), ["Home", "Search", "Library", "Account"], tab, n => { tab = n; openList = null; render(); });
  buttons($("chips"), tab === "Home" ? ["For you", "Trending", "Rock", "Pop", "Electronic"] : [], genre, n => { genre = n; render(); });
  $("search").hidden = tab !== "Search";
  $("auth").hidden = tab !== "Account" || !!user || !fb;
  $("out").hidden = tab !== "Account" || !user;
  $("heading").textContent = tab === "Home" ? genre : tab;
  $("msg").textContent = "";
  rows($("list"), []);
  if (tab === "Library") return library();
  if (tab === "Account")
    return $("msg").textContent = user ? "Signed in as " + user.email : fb ? "Sign in to sync your library." : "Sign in is not set up yet. Add your Firebase keys to config.js.";
  const q = $("search").value.trim();
  if (tab === "Search" && !q) return;
  $("msg").textContent = "Loading…";
  try {
    const list = tab === "Search" ? await load("/tracks/search?query=" + encodeURIComponent(q))
      : genre === "For you" ? await forYou()
      : await load("/tracks/trending?time=week" + (genre === "Trending" ? "" : "&genre=" + genre));
    if (id !== request) return;
    $("msg").textContent = list.length ? "" : "No songs found.";
    rows($("list"), list);
  } catch {
    if (id === request) $("msg").textContent = "Couldn’t load songs. Check your internet and try again.";
  }
}

async function play(i) {
  index = i;
  const t = queue[i];
  audio.src = `${API}/tracks/${t.id}/stream?app_name=sur`;
  audio.playbackRate = rate;
  audio.play().catch(() => {});
  $("mini").hidden = false;
  $("openBtn").textContent = `${t.title} by ${t.user.name}`;
  $("title").textContent = t.title;
  $("artist").textContent = t.user.name;
  $("cover").src = t.artwork?.["480x480"] || "";
  $("seek").max = t.duration;
  $("download").hidden = !t.is_downloadable || t.is_download_gated;
  $("download").href = `${API}/tracks/${t.id}/download?app_name=sur`;
  showLike();
  data.recent = [slim(t), ...data.recent.filter(x => x.id !== t.id)].slice(0, 30);
  save();
  rows($("more"), []);
  try {
    const list = await load(`/users/${t.user.id}/tracks?limit=10`);
    if (queue[index] === t) rows($("more"), list.filter(x => x.id !== t.id));
  } catch {}
}

const step = d => {
  if (!queue.length) return;
  const jump = shuffle && queue.length > 1 ? 1 + Math.floor(Math.random() * (queue.length - 1)) : d;
  play((index + jump + queue.length) % queue.length);
};
const toggle = () => audio.paused ? audio.play() : audio.pause();
const showLike = () => $("like").textContent = has(data.likes, queue[index]) ? "Liked" : "Like";
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

$("play").onclick = $("miniPlay").onclick = toggle;
$("prev").onclick = () => step(-1);
$("next").onclick = () => step(1);
$("openBtn").onclick = () => $("player").hidden = false;
$("close").onclick = () => { $("player").hidden = true; if (tab === "Library") render(); };
$("shuffle").onclick = () => { shuffle = !shuffle; $("shuffle").classList.toggle("on", shuffle); };
$("speed").onclick = () => {
  rate = rate === 1 ? 1.2 : rate === 1.2 ? 0.85 : 1;
  audio.playbackRate = rate;
  $("speed").textContent = `Speed ${rate}x`;
};
$("like").onclick = () => {
  const t = queue[index];
  data.likes = has(data.likes, t) ? data.likes.filter(x => x.id !== t.id) : [slim(t), ...data.likes];
  save();
  showLike();
};
$("download").onclick = () => {
  const t = queue[index];
  data.downloads = [slim(t), ...data.downloads.filter(x => x.id !== t.id)];
  save();
};
$("add").onclick = () => {
  const t = slim(queue[index]);
  const names = data.playlists.map((p, i) => `${i + 1}. ${p.name}`).join("\n");
  const pick = names ? prompt(`Type a number, or 0 for a new playlist
${names}`) : "0";
  if (pick === null) return;
  const pl = pick === "0" ? newList() : data.playlists[pick - 1];
  if (!pl) return;
  if (!has(pl.tracks, t)) pl.tracks.push(t);
  save();
  alert("Added to " + pl.name);
};
$("share").onclick = () => {
  const url = "https://audius.co/tracks/" + queue[index].id;
  (navigator.share ? navigator.share({ url }) : navigator.clipboard.writeText(url)).catch(() => {});
};
audio.onplay = audio.onpause = () => $("play").textContent = $("miniPlay").textContent = audio.paused ? "Play" : "Pause";
audio.ontimeupdate = () => {
  $("seek").value = audio.currentTime;
  $("time").textContent = `${clock(audio.currentTime)} / ${clock(queue[index].duration)}`;
};
audio.onended = () => step(1);
$("seek").oninput = () => audio.currentTime = $("seek").value;

let timer;
$("search").oninput = () => { clearTimeout(timer); timer = setTimeout(render, 350); };
render();

async function startFirebase() {
  if (!window.FIREBASE_CONFIG?.apiKey) return;
  const base = "https://www.gstatic.com/firebasejs/12.0.0/firebase-";
  const [app, auth, store] = await Promise.all(["app", "auth", "firestore"].map(n => import(base + n + ".js")));
  const instance = app.initializeApp(window.FIREBASE_CONFIG);
  fb = { ...auth, ...store, auth: auth.getAuth(instance), db: store.getFirestore(instance) };
  const fail = e => $("msg").textContent = "That didn’t work: " + (e.code || e.message);
  $("auth").onsubmit = e => {
    e.preventDefault();
    const method = e.submitter?.name === "up" ? fb.createUserWithEmailAndPassword : fb.signInWithEmailAndPassword;
    method(fb.auth, $("email").value, $("pass").value).catch(fail);
  };
  $("google").onclick = () => fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider()).catch(fail);
  $("reset").onclick = () => fb.sendPasswordResetEmail(fb.auth, $("email").value)
    .then(() => $("msg").textContent = "Check your email for the reset link.").catch(fail);
  $("out").onclick = async () => {
    await fb.signOut(fb.auth);
    data = empty();
    try { localStorage.removeItem("vmmax"); localStorage.removeItem("vmmax-owner"); localStorage.removeItem("sur-likes"); } catch {}
    render();
  };
  fb.onAuthStateChanged(fb.auth, async u => {
    user = null;
    if (u) try {
      const snap = await fb.getDoc(fb.doc(fb.db, "users", u.uid));
      const cloud = { ...empty(), ...snap.data() };
      let same = false;
      try { same = localStorage.getItem("vmmax-owner") === u.uid; localStorage.setItem("vmmax-owner", u.uid); } catch {}
      if (!same) for (const key in cloud)
        cloud[key] = [...new Map([...data[key], ...cloud[key]].map(x => [x.id, x])).values()];
      data = cloud;
      user = u;
      save();
    } catch { tab = "Account"; render(); return fail({ message: "Couldn’t load your library. Reload to try again." }); }
    render();
  });
  render();
}
startFirebase().catch(() => {});
