const API = "https://api.audius.co/v1";
const $ = id => document.getElementById(id);
const audio = $("audio");
let tab = "Discover", genre = "All", queue = [], index = 0, shuffle = false, rate = 1, request = 0;
let likes = [];
try { likes = JSON.parse(localStorage.getItem("sur-likes")) || []; } catch {}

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

async function render() {
  const id = ++request;
  const browse = tab === "Discover" || tab === "Charts";
  buttons($("tabs"), ["Discover", "Charts", "Search", "Library"], tab, n => { tab = n; render(); });
  buttons($("chips"), browse ? ["All", "Rock", "Pop", "Electronic"] : [], genre, n => { genre = n; render(); });
  $("search").hidden = tab !== "Search";
  $("heading").textContent = { Discover: "Trending this week", Charts: "Top this month", Search: "Search", Library: "Liked songs" }[tab];
  rows($("list"), []);
  if (tab === "Library") {
    $("msg").textContent = likes.length ? "" : "Tap Like on a song to save it here.";
    return rows($("list"), likes);
  }
  const q = $("search").value.trim();
  if (tab === "Search" && !q) return $("msg").textContent = "";
  $("msg").textContent = "Loading…";
  const g = genre === "All" ? "" : "&genre=" + genre;
  try {
    const list = await load(tab === "Search"
      ? "/tracks/search?query=" + encodeURIComponent(q)
      : "/tracks/trending?time=" + (tab === "Charts" ? "month" : "week") + g);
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
const showLike = () => $("like").textContent = likes.some(t => t.id === queue[index].id) ? "Liked" : "Like";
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
  likes = likes.some(x => x.id === t.id) ? likes.filter(x => x.id !== t.id) : [t, ...likes];
  try { localStorage.setItem("sur-likes", JSON.stringify(likes)); } catch {}
  showLike();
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
