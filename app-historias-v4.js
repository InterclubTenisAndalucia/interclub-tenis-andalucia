/* ============================================================
   Interclub Tenis Andalucía · web oficial
   Datos reales de Supabase + fichas, plantillas y jugadores.
   ============================================================ */
const state = {
  clubs: [],
  players: [],
  playerFavorites: new Set(),
  playerFavoritesOnly: false,
  matches: [],
  season: null,
  live: false,
  favorites: new Set(),
  favoritesOnly: false,
  search: "",
  playerSearch: "",
  playerClub: "all",
  playerProvince: "all",
  playerFedOnly: false,
  playerLimit: 24,
  activeClub: null,
  rosterFilter: "all",
  rosterSort: "name",
  picked: [],
  focusPlayer: null,
  lastTrigger: null
};

const FAV_KEY = "interclub-oficial-favoritos-v1";
const PLAYER_FAV_KEY = "interclub-jugadores-favoritos-v1";
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

function escapeHTML(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

function normalize(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function initials(name) {
  return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
}

function slug(value) {
  return normalize(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function safeCrestURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "jvqgvdwbbqfoxmhxubkz.supabase.co" && url.pathname.startsWith("/storage/v1/object/public/club-crests/")
      ? escapeHTML(url.href) : null;
  } catch (error) { return null; }
}

function safePhotoURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "jvqgvdwbbqfoxmhxubkz.supabase.co" && url.pathname.startsWith("/storage/v1/object/public/player-photos/")
      ? escapeHTML(url.href) : null;
  } catch (error) { return null; }
}

function crestMarkup(club) {
  if (club && club.crest) {
    return '<span class="crest crest--photo"><img src="' + club.crest + '" alt="Escudo de ' + escapeHTML(club.name) + '" loading="lazy" decoding="async"></span>';
  }
  return '<span class="crest" aria-label="Escudo oficial pendiente">' + escapeHTML((club && (club.code || initials(club.name))) || "ITA") + '</span>';
}

/* --- Favoritos --- */
function displayClubName(name) {
  return typeof name === "string" && name.trim().toUpperCase() === "CD TENIS GILENA"
    ? "CD Tenis Gilena"
    : name;
}

function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
    state.favorites = new Set(Array.isArray(saved) ? saved.map(displayClubName) : []);
  } catch (error) { state.favorites = new Set(); }
}

function saveFavorites() {
  try { localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(state.favorites))); } catch (error) { /* sin almacenamiento */ }
}

function loadPlayerFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(PLAYER_FAV_KEY) || "[]");
    state.playerFavorites = new Set(Array.isArray(saved) ? saved : []);
  } catch (error) { state.playerFavorites = new Set(); }
}

function isPlayerFavorite(id) { return state.playerFavorites.has(id); }

function togglePlayerFavorite(id) {
  if (!id) return;
  if (state.playerFavorites.has(id)) state.playerFavorites.delete(id);
  else state.playerFavorites.add(id);
  try { localStorage.setItem(PLAYER_FAV_KEY, JSON.stringify(Array.from(state.playerFavorites))); } catch (error) { /* sin almacenamiento */ }
  syncPlayerFavoriteButtons();
  renderPlayers();
  if (state.activeClub) renderRoster();
  const player = state.players.find((item) => item.id === id);
  showToast(state.playerFavorites.has(id)
    ? (player ? player.name + " añadido a favoritos" : "Jugador añadido a favoritos")
    : (player ? player.name + " quitado de favoritos" : "Jugador quitado de favoritos"));
}

function syncPlayerFavoriteButtons() {
  $$("[data-player-fav]").forEach((button) => {
    const id = button.getAttribute("data-player-fav");
    const favorite = isPlayerFavorite(id);
    button.setAttribute("aria-pressed", String(favorite));
    button.textContent = favorite ? "★" : "☆";
    const player = state.players.find((item) => item.id === id);
    button.setAttribute("aria-label", (favorite ? "Quitar de favoritos a " : "Añadir a favoritos a ") + (player ? player.name : "este jugador"));
  });
  $$(".player-tile, .player-card-wrap").forEach((item) => {
    const button = item.querySelector("[data-player-fav]");
    item.classList.toggle("is-player-favorite", !!button && isPlayerFavorite(button.getAttribute("data-player-fav")));
  });
  const count = document.getElementById("player-fav-count");
  if (count) count.textContent = String(state.playerFavorites.size);
  const filter = document.getElementById("player-fav-filter");
  if (filter) {
    filter.setAttribute("aria-pressed", String(state.playerFavoritesOnly));
    filter.classList.toggle("is-active", state.playerFavoritesOnly);
  }
}

function isFavorite(name) { return state.favorites.has(name); }

function toggleFavorite(name) {
  if (state.favorites.has(name)) state.favorites.delete(name);
  else state.favorites.add(name);
  saveFavorites();
  syncFavoriteButtons();
  if (state.favoritesOnly) renderClubs();
  const button = document.getElementById("fav-filter");
  if (button) {
    button.setAttribute("aria-pressed", String(state.favoritesOnly));
    button.classList.toggle("is-active", state.favoritesOnly);
  }
  showToast(isFavorite(name) ? "Club añadido a favoritos" : "Club quitado de favoritos");
}

function syncFavoriteButtons() {
  $$("[data-fav]").forEach((button) => {
    const name = button.getAttribute("data-fav");
    const favorite = isFavorite(name);
    button.setAttribute("aria-pressed", String(favorite));
    if (button.classList.contains("club-fav")) button.textContent = favorite ? "★" : "☆";
    else if (button.classList.contains("club-dialog__fav")) button.textContent = favorite ? "★ En favoritos" : "☆ Favorito";
  });
  $$(".club-card").forEach((card) => card.classList.toggle("is-favorite", isFavorite(card.getAttribute("data-club"))));
  const count = document.getElementById("fav-count");
  if (count) count.textContent = String(state.favorites.size);
  const filter = document.getElementById("fav-filter");
  if (filter) {
    filter.classList.toggle("is-active", state.favoritesOnly);
    filter.setAttribute("aria-pressed", String(state.favoritesOnly));
  }
}

/* --- Avisos --- */
let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

/* --- Competición --- */
function partResult(part) {
  let home = 0;
  let away = 0;
  (part.sets || []).forEach((set) => {
    if (set[0] > set[1]) home += 1;
    else if (set[1] > set[0]) away += 1;
  });
  return { home: home, away: away, winner: home > away ? "home" : "away" };
}

function matchResult(match) {
  let home = 0;
  let away = 0;
  (match.parts || []).forEach((part) => {
    if (partResult(part).winner === "home") home += 1;
    else away += 1;
  });
  return { home: home, away: away };
}

function makeStandings() {
  const table = new Map();
  state.clubs.forEach((club) => {
    table.set(club.name, { club: club, points: 0, setsFor: 0, setsAgainst: 0, gamesFor: 0, gamesAgainst: 0 });
  });
  state.matches.forEach((match) => {
    (match.parts || []).forEach((part) => {
      const result = partResult(part);
      const home = table.get(match.home);
      const away = table.get(match.away);
      if (!home || !away) return;
      home.points += result.winner === "home" ? 1 : 0;
      away.points += result.winner === "away" ? 1 : 0;
      home.setsFor += result.home;
      home.setsAgainst += result.away;
      away.setsFor += result.away;
      away.setsAgainst += result.home;
      (part.sets || []).forEach((set) => {
        home.gamesFor += set[0]; home.gamesAgainst += set[1];
        away.gamesFor += set[1]; away.gamesAgainst += set[0];
      });
    });
  });
  return Array.from(table.values()).sort((a, b) =>
    (b.points - a.points) ||
    (b.setsFor - a.setsFor) ||
    (a.setsAgainst - b.setsAgainst) ||
    ((b.setsFor - b.setsAgainst) - (a.setsFor - a.setsAgainst)) ||
    (b.gamesFor - a.gamesFor) ||
    (a.gamesAgainst - b.gamesAgainst) ||
    ((b.gamesFor - b.gamesAgainst) - (a.gamesFor - a.gamesAgainst))
  );
}

function signed(value) { return value > 0 ? "+" + value : String(value); }

function renderPodium(standings) {
  const podium = document.getElementById("standings-podium");
  if (!podium) return;
  if (!state.matches.length) {
    podium.innerHTML = "";
    podium.setAttribute("aria-label", "Sin resultados que mostrar");
    return;
  }
  const leaders = standings.slice(0, 3);
  const topPoints = Math.max(1, leaders[0] ? leaders[0].points : 1);
  podium.setAttribute("aria-label", "Tres primeras posiciones oficiales");
  podium.innerHTML = leaders.map((item, index) => {
    const club = item.club;
    const progress = Math.round((item.points / topPoints) * 100);
    return '<li class="podium-card podium-card--' + (index + 1) + '" aria-label="Puesto ' + (index + 1) + ': ' + escapeHTML(club.name) + ', ' + item.points + ' puntos"><div class="podium-place"><strong>' + String(index + 1).padStart(2, "0") + '</strong><span>' + (index === 0 ? "Líder" : "Puesto") + '</span></div><div class="podium-team">' + crestMarkup(club) + '<span><strong>' + escapeHTML(club.name) + '</strong><small>' + escapeHTML(club.town) + '</small></span></div><div><div class="podium-score"><strong>' + item.points + '</strong><span>puntos</span></div><div class="podium-meter" aria-hidden="true"><span style="width:' + progress + '%"></span></div></div></li>';
  }).join("");
}

function renderStandings() {
  const standings = makeStandings();
  renderPodium(standings);
  const table = document.querySelector(".standings-table");
  if (table) table.classList.toggle("is-pending", !state.matches.length);
  const rows = standings.map((item, index) => {
    const club = item.club;
    const setDiff = signed(item.setsFor - item.setsAgainst);
    const gameDiff = signed(item.gamesFor - item.gamesAgainst);
    const mobileStats = '<span class="standings-mobile-stats"><span>Sets + <b>' + item.setsFor + '</b></span><span>Sets − <b>' + item.setsAgainst + '</b></span><span>Dif. sets <b>' + setDiff + '</b></span><span>Juegos + <b>' + item.gamesFor + '</b></span><span>Juegos − <b>' + item.gamesAgainst + '</b></span><span>Dif. juegos <b>' + gameDiff + '</b></span></span>';
    return '<tr><td class="rank">' + (state.matches.length ? String(index + 1).padStart(2, "0") : "—") + '</td><td><button type="button" class="club-name-cell club-name-btn" data-open-club="' + escapeHTML(club.name) + '">' + crestMarkup(club) + '<span><strong>' + escapeHTML(club.name) + '</strong><small>' + escapeHTML(club.town) + '</small>' + mobileStats + '</span></button></td><td class="points">' + item.points + '</td><td>' + item.setsFor + '</td><td>' + item.setsAgainst + '</td><td>' + setDiff + '</td><td>' + item.gamesFor + '</td><td>' + item.gamesAgainst + '</td><td>' + gameDiff + '</td></tr>';
  }).join("");
  document.getElementById("standings-rows").innerHTML = rows || '<tr><td colspan="9">Todavía no hay clubes que mostrar.</td></tr>';
}

function renderPart(part, index, match) {
  const result = partResult(part);
  const setLine = (part.sets || []).map((set) => set[0] + "–" + set[1]).join(" · ");
  const winnerName = result.winner === "home" ? match.home : match.away;
  const homePlayers = part.homePlayers || String((part.players || [])[0] || "").split(/\s*\/\s*/).filter(Boolean);
  const awayPlayers = part.awayPlayers || String((part.players || [])[1] || "").split(/\s*\/\s*/).filter(Boolean);
  return '<article class="part-card"><div class="part-label"><span>0' + (index + 1) + " / " + escapeHTML(part.type) + '</span><span>Mejor de 3 sets</span></div><div class="part-player"><span class="match-player-list">' + matchPlayersMarkup(homePlayers, match.home) + '</span><strong>' + result.home + '</strong></div><div class="part-player"><span class="match-player-list">' + matchPlayersMarkup(awayPlayers, match.away) + '</span><strong>' + result.away + '</strong></div><div class="part-sets">Sets: ' + escapeHTML(setLine) + '</div><div class="part-winner">Punto para ' + escapeHTML(winnerName) + '</div></article>';
}

function matchPlayersMarkup(names, clubName) {
  return (names || []).map((rawName) => {
    const name = String(rawName || "").trim();
    if (!name) return "";
    const rosterPlayer = state.players.find((player) =>
      player.clubName === clubName && normalize(player.name) === normalize(name)
    );
    const photo = rosterPlayer && rosterPlayer.photo
      ? '<img src="' + rosterPlayer.photo + '" alt="" loading="lazy" decoding="async">'
      : '<span class="match-player__initials" aria-hidden="true">' + escapeHTML(initials(name)) + '</span>';
    return '<span class="match-player"><span class="match-player__photo">' + photo + '</span><span class="match-player__name">' + escapeHTML(name) + '</span></span>';
  }).join("");
}

function renderMatches(round) {
  const list = document.getElementById("match-list");
  const toolbar = document.querySelector(".match-toolbar");
  const calendar=[...state.matches,...(state.scheduledMatches||[])];
  if (!calendar.length) {
    if (toolbar) toolbar.hidden = true;
    list.innerHTML = '<div class="empty-state">Todavía no hay actas validadas. Cuando la organización publique los primeros resultados, aparecerán aquí con sus tres partidos y marcadores.</div>';
    return;
  }
  if (toolbar) toolbar.hidden = false;
  const filtered = calendar.filter((match) => round === "all" || String(match.round) === round);
  if (!filtered.length) {
    list.innerHTML = '<div class="empty-state">No hay cruces validados para esta jornada.</div>';
    return;
  }
  list.innerHTML = filtered.map((m,i)=>storyMatchMarkup(m,i)).join("");
  list.querySelectorAll("[data-story]").forEach(b=>b.onclick=async()=>{b.disabled=true;try{await exportMatchStory(filtered[Number(b.dataset.story)])}catch(e){showToast("No se pudo generar PNG: "+e.message)}finally{b.disabled=false}});

}

/* --- Clubes --- */
function renderClubCard(club) {
  const favorite = isFavorite(club.name);
  const players = club.players || [];
  const federated = players.filter((player) => player.federated).length;
  const rosterLabel = players.length ? players.length + (players.length === 1 ? " jugador" : " jugadores") : "Sin plantilla";
  const statusLabel = players.length ? (federated ? federated + " federados" : "Plantilla oficial") : "Ficha del club";
  return '<article class="club-card' + (favorite ? " is-favorite" : "") + '" data-club="' + escapeHTML(club.name) + '"><button class="club-fav" type="button" data-fav="' + escapeHTML(club.name) + '" aria-pressed="' + favorite + '" aria-label="' + (favorite ? "Quitar " : "Añadir ") + escapeHTML(club.name) + (favorite ? " de favoritos" : " a favoritos") + '">' + (favorite ? "★" : "☆") + '</button><div class="club-card-top">' + crestMarkup(club) + '<div class="club-card-heading"><h3>' + escapeHTML(club.name) + '</h3><p>' + escapeHTML(club.town) + '</p></div></div><div class="club-card-footer"><span>' + rosterLabel + '</span><span>' + statusLabel + '</span></div><button class="club-open" type="button" data-club="' + escapeHTML(club.name) + '">Ver ficha <span class="club-open__meta">' + rosterLabel + ' <i aria-hidden="true">→</i></span></button></article>';
}

function renderClubs() {
  const grid = document.getElementById("club-grid");
  if (!grid) return;
  const term = normalize(state.search);
  const filtered = state.clubs.filter((club) => {
    const matches = !term || normalize(club.name + " " + club.town + " " + club.province).includes(term);
    return matches && (!state.favoritesOnly || isFavorite(club.name));
  });
  if (!filtered.length) {
    const message = state.favoritesOnly
      ? (state.favorites.size ? "No hay favoritos que coincidan con esta búsqueda." : "Todavía no has marcado ningún club. Pulsa la estrella de una ficha para guardarlo aquí.")
      : "No encontramos clubes con ese nombre. Prueba con otra búsqueda.";
    grid.innerHTML = '<div class="club-empty"><p>' + message + '</p><button class="club-empty__reset" type="button" data-clear-clubs>Ver todos los clubes</button></div>';
    updateClubTools();
    return;
  }
  grid.innerHTML = filtered.map(renderClubCard).join("");
  updateClubTools();
}

function updateClubTools() {
  const results = document.getElementById("club-results");
  if (results) {
    const total = state.clubs.length;
    const term = state.search.trim();
    let text = total + " clubes · pulsa una ficha para ver la plantilla";
    if (state.favoritesOnly) text = state.favorites.size + " de " + total + " clubes en favoritos";
    if (term) text = "Buscando “" + term + "” en " + total + " clubes";
    if (state.favoritesOnly && term) text = "Buscando “" + term + "” en tus favoritos";
    results.textContent = text;
  }
  const clear = document.getElementById("club-search-clear");
  if (clear) clear.hidden = state.search.length === 0;
  const count = document.getElementById("fav-count");
  if (count) count.textContent = String(state.favorites.size);
  const filter = document.getElementById("fav-filter");
  if (filter) {
    filter.classList.toggle("is-active", state.favoritesOnly);
    filter.setAttribute("aria-pressed", String(state.favoritesOnly));
  }
}

function resetClubFilters() {
  state.favoritesOnly = false;
  state.search = "";
  const search = document.getElementById("club-search");
  if (search) search.value = "";
  renderClubs();
  if (search) search.focus();
}

/* --- Jugadores --- */
function renderPlayerTile(player) {
  const photo = player.photo
    ? '<img class="player-tile__photo" src="' + player.photo + '" alt="Foto de ' + escapeHTML(player.name) + '" loading="lazy" decoding="async">'
    : '<span class="player-tile__photo" aria-hidden="true">' + escapeHTML(initials(player.name)) + '</span>';
  const badges = (player.federated ? '<span class="badge badge--fed">Federado</span>' : "") + (player.captain ? '<span class="badge">Capitán</span>' : "");
  const favorite = isPlayerFavorite(player.id);
  return '<article class="player-tile' + (favorite ? " is-player-favorite" : "") + '"><button class="player-fav player-fav--tile" type="button" data-player-fav="' + escapeHTML(player.id) + '" aria-pressed="' + favorite + '" aria-label="' + (favorite ? "Quitar de favoritos a " : "Añadir a favoritos a ") + escapeHTML(player.name) + '">' + (favorite ? "★" : "☆") + '</button><button class="player-tile-open" type="button" data-player-id="' + escapeHTML(player.id) + '" data-club="' + escapeHTML(player.clubName) + '">' + photo + '<span class="player-tile__body"><span class="player-tile__name">' + escapeHTML(player.name) + '</span><span class="player-tile__club">' + escapeHTML(player.clubName) + ' · ' + escapeHTML(player.province || player.clubTown) + '</span><span class="player-tile__badges">' + (badges || '<span class="badge">Jugador</span>') + '</span></span></button></article>';
}

function filteredPlayers() {
  const term = normalize(state.playerSearch);
  return state.players.filter((player) => {
    if (state.playerFavoritesOnly && !isPlayerFavorite(player.id)) return false;
    if (state.playerFedOnly && !player.federated) return false;
    if (state.playerClub !== "all" && player.clubName !== state.playerClub) return false;
    if (state.playerProvince !== "all" && player.province !== state.playerProvince) return false;
    if (!term) return true;
    return normalize(player.name + " " + player.clubName + " " + player.clubTown).includes(term);
  }).sort((a, b) => a.name.localeCompare(b.name, "es"));
}

function renderPlayers() {
  const grid = document.getElementById("player-grid");
  if (!grid) return;
  const players = filteredPlayers();
  const visible = players.slice(0, state.playerLimit);
  grid.innerHTML = visible.length
    ? visible.map(renderPlayerTile).join("")
    : '<div class="club-empty"><p>No encontramos jugadores con esos filtros. Prueba a quitar alguno.</p><button class="club-empty__reset" type="button" data-clear-players>Ver todos los jugadores</button></div>';
  const results = document.getElementById("player-results");
  if (results) {
    results.textContent = players.length
      ? players.length + " jugadores · mostrando " + Math.min(visible.length, players.length) + (state.playerFavoritesOnly ? " · tus favoritos" : "")
      : (state.playerFavoritesOnly && !state.playerFavorites.size ? "Aún no has guardado jugadores favoritos" : "Sin jugadores que coincidan con la búsqueda");
  }
  const more = document.getElementById("player-more");
  if (more) more.hidden = visible.length >= players.length;
  const clear = document.getElementById("player-search-clear");
  if (clear) clear.hidden = state.playerSearch.length === 0;
  syncPlayerFavoriteButtons();
}

function fillPlayerFilters() {
  const clubSelect = document.getElementById("player-club");
  if (clubSelect) {
    clubSelect.innerHTML = '<option value="all">Todos los clubes</option>' + state.clubs.map((club) => '<option value="' + escapeHTML(club.name) + '">' + escapeHTML(club.name) + '</option>').join("");
  }
  const provinceSelect = document.getElementById("player-province");
  if (provinceSelect) {
    const provinces = Array.from(new Set(state.clubs.map((club) => club.province).filter(Boolean))).sort((a, b) => a.localeCompare(b, "es"));
    provinceSelect.innerHTML = '<option value="all">Todas</option>' + provinces.map((province) => '<option value="' + escapeHTML(province) + '">' + escapeHTML(province) + '</option>').join("");
  }
}

/* --- Ficha de club --- */
function getRoster(club) {
  let players = (club.players || []).slice();
  if (state.rosterFilter === "federated") players = players.filter((player) => player.federated);
  if (state.rosterFilter === "captains") players = players.filter((player) => player.captain);
  if (state.rosterSort === "federated") players.sort((a, b) => (Number(b.federated) - Number(a.federated)) || a.name.localeCompare(b.name, "es"));
  else if (state.rosterSort === "captains") players.sort((a, b) => (Number(b.captain) - Number(a.captain)) || a.name.localeCompare(b.name, "es"));
  else players.sort((a, b) => a.name.localeCompare(b.name, "es"));
  return players;
}

function rosterTab(filter, label, count) {
  return '<button type="button" role="tab" id="roster-tab-' + filter + '" data-roster-filter="' + filter + '" aria-selected="' + (state.rosterFilter === filter) + '" aria-controls="roster-panel" tabindex="' + (state.rosterFilter === filter ? "0" : "-1") + '">' + label + ' <span>' + count + '</span></button>';
}

function playerCardMarkup(player) {
  const picked = state.picked.indexOf(player.id) >= 0;
  const favorite = isPlayerFavorite(player.id);
  const photo = player.photo
    ? '<img src="' + player.photo + '" alt="" loading="lazy" decoding="async">'
    : escapeHTML(initials(player.name));
  const meta = [player.federated ? "Federado" : "No federado"];
  if (Number.isInteger(player.age)) meta.push(player.age + " años");
  if (player.note) meta.push(player.note);
  const record = player.captain
    ? '<span class="player-card__record"><strong>★</strong><small>Capitán</small></span>'
    : (player.federated ? '<span class="player-card__record"><strong>✓</strong><small>Federado</small></span>' : '<span class="player-card__record"><strong>·</strong><small>Jugador</small></span>');
  return '<div class="player-card-wrap' + (favorite ? " is-player-favorite" : "") + '"><button class="player-fav player-fav--row" type="button" data-player-fav="' + escapeHTML(player.id) + '" aria-pressed="' + favorite + '" aria-label="' + (favorite ? "Quitar de favoritos a " : "Añadir a favoritos a ") + escapeHTML(player.name) + '">' + (favorite ? "★" : "☆") + '</button><button type="button" class="player-card' + (picked ? " is-picked" : "") + '" data-player-id="' + escapeHTML(player.id) + '" aria-pressed="' + picked + '"><span class="player-card__pick" aria-hidden="true">' + (picked ? "✓" : "＋") + '</span><span class="player-card__avatar" aria-hidden="true">' + photo + '</span><span class="player-card__body"><span class="player-card__name">' + escapeHTML(player.name) + (player.captain ? '<span class="player-card__badge">Capitán</span>' : "") + '</span><span class="player-card__meta">' + escapeHTML(meta.join(" · ")) + '</span></span>' + record + '</button></div>';
}

function renderRoster() {
  const club = state.activeClub;
  const panel = document.getElementById("roster-panel");
  if (!club || !panel) return;
  const players = getRoster(club);
  panel.innerHTML = players.length
    ? players.map(playerCardMarkup).join("")
    : '<div class="roster-empty"><strong>Plantilla pendiente</strong><p>Este club todavía no ha registrado sus jugadores en el área privada.</p></div>';
  panel.setAttribute("aria-labelledby", "roster-tab-" + state.rosterFilter);
  $$("[data-roster-filter]").forEach((button) => {
    const selected = button.getAttribute("data-roster-filter") === state.rosterFilter;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  renderCompare();
  if (state.focusPlayer) {
    const target = panel.querySelector('[data-player-id="' + CSS.escape(state.focusPlayer) + '"]');
    state.focusPlayer = null;
    if (target) {
      target.classList.add("is-highlighted");
      setTimeout(() => target.scrollIntoView({ block: "center", behavior: "smooth" }), 120);
      setTimeout(() => target.classList.remove("is-highlighted"), 2200);
    }
  }
}

function comparePersonMarkup(player) {
  return '<article class="compare-person"><span class="compare-person__tag">Jugador</span><strong>' + escapeHTML(player.name) + '</strong><small>' + escapeHTML(player.clubName) + '</small><div class="compare-stats"><div><strong>' + (player.federated ? "Sí" : "No") + '</strong><span>Federado</span></div><div><strong>' + (player.captain ? "Sí" : "No") + '</strong><span>Capitán</span></div><div><strong>' + escapeHTML(player.province || "—") + '</strong><span>Provincia</span></div></div></article>';
}

function renderCompare() {
  const wrap = document.getElementById("roster-compare");
  if (!wrap) return;
  const club = state.activeClub;
  const players = state.picked.map((id) => (club.players || []).find((player) => player.id === id)).filter(Boolean);
  if (players.length < 2) {
    wrap.hidden = true;
    wrap.innerHTML = "";
    return;
  }
  wrap.hidden = false;
  wrap.innerHTML = '<div class="compare-head"><strong>Comparación rápida</strong><button type="button" data-compare-clear>Quitar selección</button></div><div class="compare-grid">' + players.map(comparePersonMarkup).join('<span class="compare-vs" aria-hidden="true">VS</span>') + '</div>';
}

function renderDialog() {
  const club = state.activeClub;
  const body = document.getElementById("club-dialog-body");
  if (!club || !body) return;
  const players = club.players || [];
  const federated = players.filter((player) => player.federated).length;
  const captains = players.filter((player) => player.captain).length;
  const favorite = isFavorite(club.name);
  body.innerHTML = '<header class="club-dialog__head"><span class="club-dialog__crest">' + crestMarkup(club) + '</span><div class="club-dialog__id"><p class="club-dialog__kicker">Ficha oficial · ' + escapeHTML(club.code || "ITA") + '</p><h2 id="club-dialog-title">' + escapeHTML(club.name) + '</h2><p>' + escapeHTML(club.town) + '</p></div><button class="club-dialog__fav" type="button" data-fav="' + escapeHTML(club.name) + '" aria-pressed="' + favorite + '">' + (favorite ? "★ En favoritos" : "☆ Favorito") + '</button></header><div class="club-dialog__body"><div class="club-facts"><div class="club-fact"><strong>' + String(players.length).padStart(2, "0") + '</strong><span>Jugadores</span></div><div class="club-fact"><strong>' + String(federated).padStart(2, "0") + '</strong><span>Federados</span></div><div class="club-fact"><strong>' + String(captains).padStart(2, "0") + '</strong><span>Capitanes</span></div><div class="club-fact"><strong>' + escapeHTML(club.province || "—") + '</strong><span>Provincia</span></div></div><div class="club-dialog__section-head"><div><p class="club-dialog__kicker">Plantilla</p><h3>Jugadores</h3></div><label class="roster-sort">Ordenar por <select id="roster-sort"><option value="name"' + (state.rosterSort === "name" ? " selected" : "") + '>Nombre</option><option value="federated"' + (state.rosterSort === "federated" ? " selected" : "") + '>Federados primero</option><option value="captains"' + (state.rosterSort === "captains" ? " selected" : "") + '>Capitanes primero</option></select></label></div><div class="roster-tabs" role="tablist" aria-label="Filtrar plantilla">' + rosterTab("all", "Todos", players.length) + rosterTab("federated", "Federados", federated) + rosterTab("captains", "Capitanes", captains) + '</div><div class="roster-panel" id="roster-panel" role="tabpanel" aria-labelledby="roster-tab-all" tabindex="0"></div><div class="roster-compare" id="roster-compare" aria-live="polite" hidden></div><p class="roster-note">Plantilla registrada por el club. Los resultados deportivos se completan con las actas validadas por la organización.</p><div class="club-actions"><button class="club-action" type="button" data-share-club>Compartir club</button><button class="club-action" type="button" data-csv-club>Descargar plantilla (CSV)</button></div></div>';
  renderRoster();
}

function openClubDialog(name, trigger, focusPlayerId) {
  const club = state.clubs.find((item) => item.name === name);
  if (!club) return;
  state.activeClub = club;
  state.lastTrigger = trigger || null;
  state.rosterFilter = "all";
  state.rosterSort = "name";
  state.picked = [];
  state.focusPlayer = focusPlayerId || null;
  renderDialog();
  const dialog = document.getElementById("club-dialog");
  if (dialog && !dialog.open) {
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }
  document.body.classList.add("is-modal-open");
  const panel = document.querySelector(".club-dialog__panel");
  if (panel) panel.scrollTop = 0;
  requestAnimationFrame(() => {
    const close = document.getElementById("club-dialog-close");
    if (close) close.focus({ preventScroll: true });
  });
}

function closeClubDialog() {
  const dialog = document.getElementById("club-dialog");
  if (!dialog) return;
  if (dialog.open && typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
  document.body.classList.remove("is-modal-open");
}

/* --- Datos --- */
function fail(message) {
  state.live = false;
  const strip = document.getElementById("data-strip");
  if (strip) strip.textContent = "No se pudieron cargar los datos oficiales";
  const note = document.getElementById("backend-note");
  if (note) note.innerHTML = "<strong>Sin conexión con la base de datos:</strong> " + escapeHTML(message) + " Recarga la página para volver a intentarlo.";
  const grid = document.getElementById("club-grid");
  if (grid) grid.innerHTML = '<div class="club-empty"><p>No se pudieron cargar los clubes. Comprueba la conexión y recarga la página.</p></div>';
  const playerGrid = document.getElementById("player-grid");
  if (playerGrid) playerGrid.innerHTML = '<div class="club-empty"><p>No se pudieron cargar los jugadores.</p></div>';
}

async function loadData() {
  const config = window.INTERCLUB_SUPABASE_CONFIG;
  if (!config || !config.url || !config.publishableKey || String(config.publishableKey).includes("PENDING")) {
    fail("falta la configuración de Supabase.");
    return;
  }
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  const db = createClient(config.url, config.publishableKey);
  const [clubResult, seasonResult, playerResult, ageResult] = await Promise.all([
    db.from("clubs").select("id,name,municipality,province,short_code,crest_url").eq("is_active", true).order("name"),
    db.from("seasons").select("id,name,is_current").eq("is_current", true).maybeSingle(),
    db.from("club_players").select("id,club_id,name,bio,photo_url,is_federated").eq("is_active", true).order("name"),
    db.rpc("list_authorized_player_ages")
  ]);
  if (clubResult.error) throw clubResult.error;
  if (seasonResult.error) throw seasonResult.error;
  if (playerResult.error) throw playerResult.error;
  const playerRows = playerResult.data || [];
  const season = seasonResult.data || null;
  const ages = new Map((ageResult.data || [])
    .filter(({ age }) => Number.isInteger(age) && age >= 0)
    .map(({ player_id, age }) => [player_id, age]));

  state.clubs = (clubResult.data || []).map((club) => ({
    id: club.id,
    name: displayClubName(club.name || ""),
    municipality: club.municipality || "",
    province: club.province || "",
    town: [club.municipality, club.province].filter(Boolean).join(" · "),
    code: club.short_code || "",
    crest: safeCrestURL(club.crest_url),
    players: []
  }));

  const playersByClub = new Map();
  playerRows.forEach((row) => {
    const bio = String(row.bio || "").trim();
    const player = {
      id: row.id,
      name: String(row.name || "").trim(),
      bio: bio,
      note: bio && !/capit/i.test(bio) ? bio : "",
      captain: /capit/i.test(bio),
      federated: !!row.is_federated,
      age: ages.get(row.id),
      photo: safePhotoURL(row.photo_url)
    };
    if (!player.name) return;
    if (!playersByClub.has(row.club_id)) playersByClub.set(row.club_id, []);
    playersByClub.get(row.club_id).push(player);
  });
  state.clubs.forEach((club) => {
    club.players = (playersByClub.get(club.id) || []).sort((a, b) => a.name.localeCompare(b.name, "es"));
    club.players.forEach((player) => {
      player.clubName = club.name;
      player.clubTown = club.town;
      player.province = club.province;
    });
  });
  state.players = state.clubs.flatMap((club) => club.players);
  state.season = season;
  state.matches = [];
  state.scheduledMatches = [];

  if (season) {
    const fixtureResult = await db.from("fixtures").select("id,round_number,scheduled_on,home_club_id,away_club_id,accepted_report_id,status").eq("season_id", season.id).in("status", ["scheduled","validated"]).order("round_number").order("scheduled_on");
    if (fixtureResult.error) throw fixtureResult.error;
    const ids = (fixtureResult.data || []).map((fixture) => fixture.accepted_report_id).filter(Boolean);
    const reportResult = ids.length ? await db.from("fixture_reports").select("id,games").in("id", ids).eq("status", "approved") : { data: [], error: null };
    if (reportResult.error) throw reportResult.error;
    const reports = new Map((reportResult.data || []).map((report) => [report.id, report.games]));
    const byId = new Map(state.clubs.map((club) => [club.id, club]));
    const liveResult = await db.from("live_scores").select("fixture_id,games");
    const liveById = new Map((liveResult.data||[]).map(x=>[x.fixture_id,x.games]));
    state.scheduledMatches = (fixtureResult.data || []).filter(f=>f.status==="scheduled").flatMap(f=>{const h=byId.get(f.home_club_id),a=byId.get(f.away_club_id);return h&&a?[{round:f.round_number,home:h.name,away:a.name,date:f.scheduled_on,status:"Programado",parts:[],liveParts:(liveById.get(f.id)||[]).map(g=>({homePlayers:g.homePlayers,awayPlayers:g.awayPlayers,sets:(g.sets||[]).map(t=>[t.home,t.away])}))}]:[]});
    state.matches = (fixtureResult.data || []).flatMap((fixture) => {
      const home = byId.get(fixture.home_club_id);
      const away = byId.get(fixture.away_club_id);
      const games = reports.get(fixture.accepted_report_id);
      if (!home || !away || !Array.isArray(games) || games.length !== 3) return [];
      return [{
        round: fixture.round_number,
        home: home.name,
        away: away.name,
        date: fixture.scheduled_on,
        status: "Resultado validado",
        parts: games.map((game) => ({
          type: game.type === "doubles" ? "Dobles" : game.type === "individual_1" ? "Individual 1" : "Individual 2",
          players: [(game.homePlayers || []).join(" / "), (game.awayPlayers || []).join(" / ")],
          homePlayers: (game.homePlayers || []).map((name) => String(name || "").trim()).filter(Boolean),
          awayPlayers: (game.awayPlayers || []).map((name) => String(name || "").trim()).filter(Boolean),
          sets: (game.sets || []).map((set) => [Number(set.home), Number(set.away)])
        }))
      }];
    });
  }

  state.live = true;
  updateTexts();
  fillPlayerFilters();
  renderStandings();
  renderClubs();
  renderPlayers();
  renderSampleStats();
  renderMatches("all");
  if (location.hash === "#calendario") renderOfficialCalendar();
  const rounds = Array.from(new Set([...state.matches,...state.scheduledMatches].map((match) => match.round))).sort((a, b) => a - b);
  const roundFilter = document.getElementById("round-filter");
  if (roundFilter) {
    roundFilter.innerHTML = '<option value="all">Todas las jornadas</option>' + rounds.map((round) => '<option value="' + round + '">Jornada ' + String(round).padStart(2, "0") + '</option>').join("");
  }
  syncFavoriteButtons();
}

function updateTexts() {
  const season = state.season;
  const strip = document.getElementById("data-strip");
  if (strip) strip.textContent = season ? season.name + " · Datos oficiales · Solo actas validadas" : "Clubes y plantillas oficiales · Temporada pendiente de configurar";
  const kicker = document.getElementById("hero-kicker");
  if (kicker) kicker.textContent = (season ? season.name : "Clubes oficiales") + " · Andalucía";
  const standingsCopy = document.getElementById("standings-copy");
  if (standingsCopy) standingsCopy.textContent = season ? "Clasificación actualizada con resultados validados" : "Sin actas validadas todavía";
  const stamp = document.getElementById("standings-stamp");
  if (stamp) stamp.textContent = season ? season.name : "Temporada pendiente";
  const matchesCopy = document.getElementById("matches-copy");
  if (matchesCopy) matchesCopy.textContent = state.scheduledMatches?.length ? "Calendario oficial y resultados validados." : state.matches.length
    ? "Abre un cruce para ver cada individual, el dobles, los jugadores y los sets. El marcador global se calcula con las tres victorias."
    : "Todavía no hay actas validadas. Cuando la organización publique los primeros resultados, aparecerán aquí con sus tres partidos y marcadores.";
  const backend = document.getElementById("backend-note");
  if (backend) backend.innerHTML = "<strong>Datos oficiales:</strong> " + state.clubs.length + " clubes y " + state.players.length + " jugadores registrados. Los resultados se publican después de que la organización valide las actas.";
  const footer = document.getElementById("footer-copy");
  if (footer) footer.textContent = "Clubes y plantillas oficiales · Resultados publicados tras la validación de la organización.";
  const statsCopy = document.getElementById("stats-copy");
  if (statsCopy) statsCopy.textContent = state.clubs.length + " clubes y " + state.players.length + " jugadores forman la competición. Estas cifras se calculan con los datos oficiales registrados por los clubes.";
  const playersCopy = document.getElementById("players-copy");
  if (playersCopy) playersCopy.textContent = state.players.length + " jugadores registrados por " + state.clubs.length + " clubes. Busca por nombre, filtra por club o provincia y abre la ficha para ver la plantilla completa.";
}

function renderSampleStats() {
  const totalClubs = state.clubs.length;
  const totalPlayers = state.players.length;
  const federated = state.players.filter((player) => player.federated).length;
  const provinces = new Set(state.clubs.map((club) => club.province).filter(Boolean)).size;
  const wrap = document.getElementById("sample-stats");
  if (!wrap) return;
  wrap.innerHTML = '<div class="format-feature"><strong>' + totalClubs + '</strong><span>Clubes oficiales</span></div><div class="format-item"><strong>' + totalPlayers + '</strong><span>Jugadores registrados</span><small>Plantillas inscritas por los clubes</small></div><div class="format-item"><strong>' + federated + '</strong><span>Jugadores federados</span><small>Datos de la base oficial</small></div><div class="format-item"><strong>' + provinces + '</strong><span>Provincias</span><small>Andalucía en la pista</small></div>';
}

/* --- Acciones de ficha --- */
async function shareClub(club) {
  const text = club.name + " · Interclub Tenis Andalucía";
  if (navigator.share) {
    try { await navigator.share({ title: text, text: text, url: location.href }); return; } catch (error) { /* cancelado */ }
  }
  try {
    await navigator.clipboard.writeText(location.href);
    showToast("Enlace copiado al portapapeles");
  } catch (error) { showToast("No se pudo compartir el enlace"); }
}

function downloadClubCSV(club) {
  const rows = [["Nombre", "Federado", "Capitán"]].concat((club.players || []).map((player) => [player.name, player.federated ? "Sí" : "No", player.captain ? "Sí" : "No"]));
  const csv = "\uFEFF" + rows.map((row) => row.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(";")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "plantilla-" + slug(club.name) + ".csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
  showToast("Plantilla descargada");
}

/* --- Eventos --- */
// Limit DOM rebuilds while typing; state still changes immediately.
function debounceRender(render, delay = 100) {
  let timer;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(render, delay);
  };
}

function bindEvents() {
  const scheduleClubRender = debounceRender(renderClubs);
  const schedulePlayerRender = debounceRender(renderPlayers);
  const clubGrid = document.getElementById("club-grid");
  if (clubGrid) {
    clubGrid.addEventListener("click", (event) => {
      const favorite = event.target.closest("[data-fav]");
      if (favorite) { event.stopPropagation(); toggleFavorite(favorite.getAttribute("data-fav")); return; }
      const clear = event.target.closest("[data-clear-clubs]");
      if (clear) { resetClubFilters(); return; }
      const open = event.target.closest("[data-club]");
      if (open) openClubDialog(open.getAttribute("data-club"), open);
    });
  }

  document.addEventListener("click", (event) => {
    const clubButton = event.target.closest(".club-name-btn, [data-open-club]");
    if (clubButton) { openClubDialog(clubButton.getAttribute("data-club") || clubButton.getAttribute("data-open-club"), clubButton); return; }
    const playerFavorite = event.target.closest("[data-player-fav]");
    if (playerFavorite) { togglePlayerFavorite(playerFavorite.getAttribute("data-player-fav")); return; }
    const favorite = event.target.closest("[data-fav]");
    if (favorite && !favorite.closest("#club-grid")) { toggleFavorite(favorite.getAttribute("data-fav")); return; }
    const compareClear = event.target.closest("[data-compare-clear]");
    if (compareClear) {
      state.picked = [];
      $$("#roster-panel .player-card").forEach((card) => { card.classList.remove("is-picked"); card.setAttribute("aria-pressed", "false"); const pick = card.querySelector(".player-card__pick"); if (pick) pick.textContent = "＋"; });
      renderCompare();
      return;
    }
    if (event.target.closest("[data-share-club]") && state.activeClub) { shareClub(state.activeClub); return; }
    if (event.target.closest("[data-csv-club]") && state.activeClub) { downloadClubCSV(state.activeClub); return; }
    if (event.target.closest("[data-clear-players]")) {
      state.playerSearch = ""; state.playerClub = "all"; state.playerProvince = "all"; state.playerFedOnly = false; state.playerFavoritesOnly = false; state.playerLimit = 24;
      const search = document.getElementById("player-search"); if (search) search.value = "";
      const club = document.getElementById("player-club"); if (club) club.value = "all";
      const province = document.getElementById("player-province"); if (province) province.value = "all";
      const fed = document.getElementById("player-fed-filter"); if (fed) fed.setAttribute("aria-pressed", "false");
      const fav = document.getElementById("player-fav-filter"); if (fav) fav.setAttribute("aria-pressed", "false");
      renderPlayers();
      return;
    }
    const tile = event.target.closest(".player-tile-open");
    if (tile) { openClubDialog(tile.getAttribute("data-club"), tile, tile.getAttribute("data-player-id")); return; }
  });

  const dialog = document.getElementById("club-dialog");
  if (dialog) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeClubDialog();
      const playerFavorite = event.target.closest("[data-player-fav]");
      if (playerFavorite) {
        event.stopPropagation();
        togglePlayerFavorite(playerFavorite.getAttribute("data-player-fav"));
        return;
      }
      const tab = event.target.closest("[data-roster-filter]");
      if (tab) { state.rosterFilter = tab.getAttribute("data-roster-filter"); renderRoster(); return; }
      const card = event.target.closest("#roster-panel .player-card");
      if (card) {
        const id = card.getAttribute("data-player-id");
        const index = state.picked.indexOf(id);
        if (index >= 0) state.picked.splice(index, 1);
        else { if (state.picked.length >= 2) state.picked.shift(); state.picked.push(id); }
        $$("#roster-panel .player-card").forEach((item) => {
          const selected = state.picked.indexOf(item.getAttribute("data-player-id")) >= 0;
          item.classList.toggle("is-picked", selected);
          item.setAttribute("aria-pressed", String(selected));
          const pick = item.querySelector(".player-card__pick");
          if (pick) pick.textContent = selected ? "✓" : "＋";
        });
        renderCompare();
        return;
      }
    });
    dialog.addEventListener("change", (event) => {
      if (event.target.id === "roster-sort") { state.rosterSort = event.target.value; renderRoster(); }
    });
    dialog.addEventListener("keydown", (event) => {
      if (!event.target.closest("[data-roster-filter]")) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const tabs = $$("#club-dialog [data-roster-filter]");
      const index = tabs.indexOf(event.target);
      if (index < 0) return;
      event.preventDefault();
      const next = tabs[(index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
      state.rosterFilter = next.getAttribute("data-roster-filter");
      renderRoster();
      const fresh = document.querySelector('[data-roster-filter="' + state.rosterFilter + '"]');
      if (fresh) fresh.focus();
    });
    dialog.addEventListener("close", () => {
      document.body.classList.remove("is-modal-open");
      const trigger = state.lastTrigger;
      if (trigger && typeof trigger.focus === "function") {
        requestAnimationFrame(() => trigger.focus({ preventScroll: true }));
        setTimeout(() => trigger.focus({ preventScroll: true }), 60);
      }
    });
  }
  const close = document.getElementById("club-dialog-close");
  if (close) close.addEventListener("click", closeClubDialog);

  const search = document.getElementById("club-search");
  if (search) search.addEventListener("input", (event) => { state.search = event.target.value; scheduleClubRender(); });
  const searchClear = document.getElementById("club-search-clear");
  if (searchClear) searchClear.addEventListener("click", resetClubFilters);
  const favFilter = document.getElementById("fav-filter");
  if (favFilter) {
    favFilter.addEventListener("click", () => {
      state.favoritesOnly = !state.favoritesOnly;
      renderClubs();
      if (state.favoritesOnly && !state.favorites.size) showToast("Marca clubes con la estrella para crear tu lista");
    });
  }

  const playerSearch = document.getElementById("player-search");
  if (playerSearch) playerSearch.addEventListener("input", (event) => { state.playerSearch = event.target.value; state.playerLimit = 24; schedulePlayerRender(); });
  const playerSearchClear = document.getElementById("player-search-clear");
  if (playerSearchClear) playerSearchClear.addEventListener("click", () => {
    state.playerSearch = ""; state.playerLimit = 24;
    if (playerSearch) { playerSearch.value = ""; playerSearch.focus(); }
    renderPlayers();
  });
  const playerClub = document.getElementById("player-club");
  if (playerClub) playerClub.addEventListener("change", (event) => { state.playerClub = event.target.value; state.playerLimit = 24; renderPlayers(); });
  const playerProvince = document.getElementById("player-province");
  if (playerProvince) playerProvince.addEventListener("change", (event) => { state.playerProvince = event.target.value; state.playerLimit = 24; renderPlayers(); });
  const playerFed = document.getElementById("player-fed-filter");
  if (playerFed) playerFed.addEventListener("click", () => {
    state.playerFedOnly = !state.playerFedOnly;
    playerFed.setAttribute("aria-pressed", String(state.playerFedOnly));
    state.playerLimit = 24;
    renderPlayers();
  });
  const playerFav = document.getElementById("player-fav-filter");
  if (playerFav) playerFav.addEventListener("click", () => {
    state.playerFavoritesOnly = !state.playerFavoritesOnly;
    playerFav.setAttribute("aria-pressed", String(state.playerFavoritesOnly));
    state.playerLimit = 24;
    renderPlayers();
    if (state.playerFavoritesOnly && !state.playerFavorites.size) showToast("Pulsa la estrella de un jugador para guardarlo");
  });
  const playerMore = document.getElementById("player-more");
  if (playerMore) playerMore.addEventListener("click", () => { state.playerLimit += 24; renderPlayers(); });

  const roundFilter = document.getElementById("round-filter");
  if (roundFilter) roundFilter.addEventListener("change", (event) => renderMatches(event.target.value));

  const menuToggle = document.getElementById("menu-toggle");
  const navigation = document.getElementById("site-navigation");
  if (menuToggle && navigation) {
    const closeMenu = () => {
      navigation.classList.remove("is-open");
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Abrir menú");
    };
    menuToggle.addEventListener("click", () => {
      const isOpen = navigation.classList.toggle("is-open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.setAttribute("aria-label", isOpen ? "Cerrar menú" : "Abrir menú");
    });
    navigation.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMenu));
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && navigation.classList.contains("is-open")) { closeMenu(); menuToggle.focus(); } });
  }
}

function bindReveal() {
  const elements = $$(".reveal");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); }
      });
    }, { threshold: 0.12 });
    elements.forEach((element) => observer.observe(element));
  } else {
    elements.forEach((element) => element.classList.add("is-visible"));
  }
}

async function start() {
  loadFavorites();
  loadPlayerFavorites();
  bindEvents();
  bindReveal();
  const clubGrid = document.getElementById("club-grid");
  if (clubGrid) clubGrid.innerHTML = '<div class="club-empty"><p>Cargando clubes oficiales…</p></div>';
  const playerGrid = document.getElementById("player-grid");
  if (playerGrid) playerGrid.innerHTML = '<div class="club-empty"><p>Cargando jugadores…</p></div>';
  try {
    await loadData();
  } catch (error) {
    console.error("No se pudieron cargar los datos oficiales", error);
    fail(error && error.message ? error.message : "error de conexión.");
    const calendarStatus = document.getElementById("ita-cal-status");
    if (calendarStatus) calendarStatus.textContent = "No se ha podido cargar el calendario oficial. Recarga la página para volver a intentarlo.";
  }
}

start();

function storyParts(m){return m.status==="Programado"?(m.liveParts||[]):m.parts||[]}
function storyStatus(m){return m.status==="Programado"?(storyParts(m).length?"EN DIRECTO · PROVISIONAL":"PROGRAMADO"):"RESULTADO VALIDADO"}
function storyMatchMarkup(m,i){const h=state.clubs.find(c=>c.name===m.home),a=state.clubs.find(c=>c.name===m.away),parts=storyParts(m),score=storyGlobal(m);return '<article class="story-match"><div class="story-paper"><header>JORNADA '+m.round+' · '+storyStatus(m)+'</header><div class="story-teams"><div>'+crestMarkup(h)+'<b>'+escapeHTML(m.home)+'</b></div><strong>'+score+'</strong><div>'+crestMarkup(a)+'<b>'+escapeHTML(m.away)+'</b></div></div>'+ (m.date?'<p class="story-date">'+escapeHTML(m.date.split("-").reverse().join("/"))+'</p>':'')+parts.map((p,j)=>'<section class="story-game"><div class="story-grid story-head"><b>'+["INDIVIDUAL 1","INDIVIDUAL 2","DOBLES"][j]+'</b><span>S1</span><span>S2</span><span>S3</span></div>'+["home","away"].map((side,k)=>'<div class="story-grid"><div>'+matchPlayersMarkup(p[side+"Players"]||[],m[side])+'</div>'+[0,1,2].map(n=>'<span class="story-score">'+escapeHTML(String(p.sets?.[n]?.[k]??"–"))+'</span>').join("")+'</div>').join("")+'</section>').join("")+'<button type="button" class="story-download" data-story="'+i+'">Descargar historia PNG ↓</button></div></article>'}
async function exportMatchStory(m){openStoryEditor(m)}
async function drawStory(m,o){const canvas=document.createElement("canvas");canvas.width=2160;canvas.height=3840;const c=canvas.getContext("2d");c.scale(2,2);const W=1080,H=1920;try{await document.fonts.load("700 40px Cinzel");await document.fonts.load("600 36px Lora")}catch{}const green="#154c36",paper=o.style==="sport"?"#ffffff":"#f7f2e3",gold="#b69a52";function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}function text(t,x,y,size=26,color=green,align="center",weight="bold"){c.font=weight+" "+size+"px Lora, Georgia, serif";c.fillStyle=color;c.textAlign=align;c.textBaseline="middle";c.fillText(String(t),x,y)}function wrap(t,x,y,w,size=28,align="center"){c.font="bold "+size+"px Lora, Georgia, serif";let line="",lines=[];for(const word of String(t).split(" ")){if(line&&c.measureText(line+" "+word).width>w){lines.push(line);line=word}else line+=(line?" ":"")+word}if(line)lines.push(line);lines.forEach((v,i)=>text(v,x,y+i*(size+7),size,green,align));return lines.length}async function pic(url,x,y,w,h,round=false){if(!url)return false;try{const im=new Image();im.crossOrigin="anonymous";im.src=url;await im.decode();const scale=round?Math.max(w/im.width,h/im.height):Math.min(w/im.width,h/im.height);c.save();if(round){c.beginPath();c.arc(x+w/2,y+h/2,w/2,0,Math.PI*2);c.clip()}c.drawImage(im,x+(w-im.width*scale)/2,y+(h-im.height*scale)/2,im.width*scale,im.height*scale);c.restore();return true}catch{return false}}rect(0,0,W,H,paper);for(let y=0;y<H;y+=80)for(let x=0;x<W;x+=80){c.fillStyle=o.style==="institution"?"#b69a52":"#247458";c.beginPath();for(let i=0;i<16;i++){let a=i*Math.PI/8,r=i%2?23:38;c.lineTo(x+40+Math.cos(a)*r,y+40+Math.sin(a)*r)}c.closePath();c.fill();c.fillStyle=gold;c.beginPath();c.arc(x+40,y+40,6,0,7);c.fill()}rect(48,100,984,1720,green);rect(56,108,968,1704,paper);c.strokeStyle=green;c.lineWidth=2;c.strokeRect(65,117,950,1686);c.font="700 40px Cinzel, Georgia, serif";c.fillStyle=green;c.textAlign="center";c.textBaseline="middle";c.fillText("INTERCLUB TENIS ANDALUCÍA",540,175);text("XV ANIVERSARIO  ·  JORNADA "+m.round,540,230,25);rect(90,270,900,60,green);text(storyStatus(m),540,300,26,paper);const clubs=[state.clubs.find(x=>x.name===m.home),state.clubs.find(x=>x.name===m.away)];for(let i=0;i<2;i++){let x=i?780:300;if(!await pic(clubs[i]?.crest,x-105,360,210,210))text(initials(m[i?"away":"home"]),x,465,52);wrap(m[i?"away":"home"],x,610,390,29)}text(storyGlobal(m),540,475,o.score);if(o.date&&m.date)text(m.date.split("-").reverse().join("/"),540,680,25);const parts=storyParts(m);if(!parts.length)text("PENDIENTE DE DISPUTAR",540,1050,38);for(let j=0;j<parts.length;j++){const p=parts[j],y=[710,1000,1290][j];rect(90,y,900,44,green);text(["INDIVIDUAL 1","INDIVIDUAL 2","DOBLES"][j],110,y+22,23,paper,"left");for(let k=0;k<3;k++)text("S"+(k+1),760+k*80,y+22,22,paper);for(let k=0;k<2;k++){const side=k?"away":"home",names=p[side+"Players"]||[],yy=y+52+k*(j===2?150:110);for(let n=0;n<names.length;n++){const py=yy+n*(o.photo+5);const player=state.players.find(v=>v.clubName===m[side]&&normalize(v.name)===normalize(names[n]));if(!await pic(player?.photo,100,py,o.photo,o.photo,true)){rect(100,py,o.photo,o.photo,green);text(initials(names[n]),100+o.photo/2,py+o.photo/2,18,paper)}wrap(names[n],114+o.photo,py+o.photo/2,600-o.photo,o.name,"left")}for(let n=0;n<3;n++){const t=p.sets?.[n],v=t?.[k],lead=t&&v>t[1-k];rect(730+n*80,yy+(j===2?o.photo-25:10),60,60,lead?green:"#e5dec8");text(v??"–",760+n*80,yy+(j===2?o.photo+5:40),30,lead?paper:green)}}}wrap("No hay nada más bonito que ver a un pueblo entero ilusionado por un mismo sueño.",540,1735,850,27);return canvas;}
async function saveStoryCanvas(canvas,m){const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));if(!blob)throw Error("Imagen no disponible");const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="Interclub-J"+m.round+"-historia-v4.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}

function storyGlobal(m){const parts=storyParts(m);if(!parts.length)return "VS";let h=0,a=0;for(const p of parts){let x=0,y=0;for(const [u,v] of p.sets||[]){const hi=Math.max(u,v),lo=Math.min(u,v);if(!((hi===6&&lo<=4)||(hi===7&&(lo===5||lo===6))||(hi>=10&&hi-lo>=2)))continue;if(u>v)x++;else y++}if(x>=2)h++;else if(y>=2)a++}return h+" — "+a}

function openStoryEditor(m){document.querySelector("#story-editor-dialog")?.remove();const d=document.createElement("dialog");d.id="story-editor-dialog";d.style.cssText="width:min(94vw,620px);max-height:90vh;overflow:auto;background:#f7f2e3;color:#154c36;border:4px double #154c36;padding:16px;box-sizing:border-box";d.innerHTML='<h2>Diseña tu cartel</h2><p>Personaliza el resultado antes de descargarlo.</p><div style="display:grid;gap:12px"><label>Estilo <select name="style"><option value="tile">Azulejo tradicional</option><option value="sport">Deportivo</option><option value="institution">Institucional dorado</option></select></label><label>Fotografías <input name="photo" type="range" min="48" max="70" value="68"></label><label>Nombres <input name="name" type="range" min="26" max="38" value="34"></label><label>Resultado global <input name="score" type="range" min="48" max="100" value="86"></label><label><input name="date" type="checkbox" checked> Mostrar fecha</label><button type="button" data-preview>Actualizar vista previa</button><div data-image style="text-align:center"></div><button type="button" data-download>Descargar PNG · 2160 × 3840</button><button type="button" data-close>Cerrar</button></div>';document.body.append(d);d.showModal();const get=n=>d.querySelector('[name="'+n+'"]');let canvas;const preview=async()=>{const b=d.querySelector("[data-preview]"),dl=d.querySelector("[data-download]");b.disabled=dl.disabled=true;try{canvas=await drawStory(m,{style:get("style").value,photo:+get("photo").value,name:+get("name").value,score:+get("score").value,date:get("date").checked});canvas.style.cssText="width:100%;max-width:320px;height:auto";d.querySelector("[data-image]").replaceChildren(canvas)}catch(e){d.querySelector("[data-image]").textContent=e.message}finally{b.disabled=dl.disabled=false}};d.querySelector("[data-preview]").onclick=preview;d.querySelector("[data-download]").onclick=async()=>{await preview();if(canvas)await saveStoryCanvas(canvas,m)};d.querySelector("[data-close]").onclick=()=>d.close();d.addEventListener("close",()=>d.remove());preview()}


/* Cartel general de jornada — datos oficiales, sin modificar encuentros */
(function roundPosterFeature(){
  const init=()=>{
    const studio=document.querySelector('#carteles .wrap'),toolbar=document.querySelector('#enfrentamientos .match-toolbar');
    if(!studio||document.getElementById('round-poster-open'))return;
    const block=document.createElement('div');block.style.cssText='padding:16px;margin:18px 0;border:1px solid #b69a52;border-radius:14px';
    block.innerHTML='<strong>Cartel general de jornada</strong><p>Todos los enfrentamientos oficiales, escudos y horarios disponibles en una sola imagen.</p><button id="round-poster-open" type="button" class="button button-ivory">Ver cartel de la jornada</button>';
    studio.querySelector('h2')?.after(block);
    const open=(preset)=>{
      if(!state.live){window.alert('Los datos oficiales todavía se están cargando.');return}
      const all=[...(state.scheduledMatches||[]),...state.matches],rounds=[...new Set(all.map(m=>m.round))].sort((a,b)=>a-b);
      if(!rounds.length){window.alert('No hay jornadas publicadas todavía.');return}
      document.getElementById('round-poster-dialog')?.remove();
      const d=document.createElement('dialog');d.id='round-poster-dialog';d.style.cssText='width:min(96vw,690px);max-height:92dvh;overflow:auto;background:#f7f2e3;color:#154c36;border:1px solid #b69a52;border-radius:16px;padding:12px;box-sizing:border-box';
      d.innerHTML='<h2 style="margin:0 0 12px">Cartel general de jornada</h2><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><label>Jornada <select data-round></select></label><button type="button" data-download disabled>Descargar PNG</button><button type="button" data-close>Cerrar</button></div><p data-status role="status"></p><div data-preview style="text-align:center"></div>';
      document.body.append(d);const sel=d.querySelector('[data-round]'),dl=d.querySelector('[data-download]'),status=d.querySelector('[data-status]');
      for(const r of rounds)sel.add(new Option('Jornada '+r,r));if(rounds.map(String).includes(String(preset)))sel.value=String(preset);
      let version=0,canvas=null;
      const loadImage=async url=>{if(!url)return null;return new Promise(resolve=>{const im=new Image();im.crossOrigin='anonymous';let settled=false;const finish=v=>{if(settled)return;settled=true;clearTimeout(timer);resolve(v)};const timer=setTimeout(()=>finish(null),5000);im.onload=()=>finish(im);im.onerror=()=>finish(null);im.src=url})};
      const preview=async()=>{
        const v=++version;canvas=null;dl.disabled=true;status.textContent='Preparando cartel…';
        try{
          const matches=all.filter(m=>String(m.round)===sel.value).sort((a,b)=>a.home.localeCompare(b.home,'es'));
          const names=new Map(state.clubs.map(c=>[c.name,c]));
          const clubs=[...new Set(matches.flatMap(m=>[m.home,m.away]))];
          const [logo,tile,...images]=await Promise.all([loadImage('assets/interclub-logo.png'),loadImage('assets/azulejo-andaluz.svg'),...clubs.map(n=>loadImage(names.get(n)?.crest))]);
          if(v!==version||!d.isConnected)return;
          const pics=new Map(clubs.map((n,i)=>[n,images[i]]));
          const W=1080,H=1920,green='#104731',deep='#073a28',paper='#fbf4df',gold='#bb8a35',blue='#164b81',ink='#122e24';
          const cv=document.createElement('canvas');cv.width=W*2;cv.height=H*2;cv.setAttribute('aria-label','Cartel de jornada '+sel.value+' con '+matches.length+' enfrentamientos');const c=cv.getContext('2d');c.scale(2,2);
          const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
          function text(t,x,y,size,color=ink,align='center',weight='700',family='Georgia'){c.fillStyle=color;c.font=weight+' '+size+'px '+family;c.textAlign=align;c.textBaseline='middle';c.fillText(String(t),x,y)}
          function fit(t,x,y,max,size,color=ink,align='center',family='Georgia',weight='700'){let z=size;do{c.font=weight+' '+z+'px '+family;if(c.measureText(t).width<=max)break;z--}while(z>12);text(t,x,y,z,color,align,weight,family)}
          function team(t,x,y,max,size){t=String(t).toLocaleUpperCase('es');let lines=[],line='';c.font='700 '+size+'px Georgia';for(const word of t.split(/\s+/)){const next=line?line+' '+word:word;if(line&&c.measureText(next).width>max){lines.push(line);line=word}else line=next}if(line)lines.push(line);if(lines.length>3){fit(t,x,y,max,size,ink,'left');return}if(lines.length===3)size=Math.min(size,20);lines.forEach((v,i)=>fit(v,x,y+(i-(lines.length-1)/2)*(size+2),max,size,ink,'left'))}
          function pic(im,x,y,w,h){if(!im||!im.naturalWidth||!im.naturalHeight)return;const z=Math.min(w/im.naturalWidth,h/im.naturalHeight);c.drawImage(im,x+(w-im.naturalWidth*z)/2,y+(h-im.naturalHeight*z)/2,im.naturalWidth*z,im.naturalHeight*z)}
          function roundRect(x,y,w,h,r,fill,border,sw=1){r=Math.min(r,w/2,h/2);c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(border){c.strokeStyle=border;c.lineWidth=sw;c.stroke()}}
          function frame(x,y,w,h,fill,border,sw=3){let k=Math.min(34,h*.25);c.beginPath();c.moveTo(x+k,y);c.lineTo(x+w-k,y);c.quadraticCurveTo(x+w-k,y+k,x+w,y+k);c.lineTo(x+w,y+h-k);c.quadraticCurveTo(x+w-k,y+h-k,x+w-k,y+h);c.lineTo(x+k,y+h);c.quadraticCurveTo(x+k,y+h-k,x,y+h-k);c.lineTo(x,y+k);c.quadraticCurveTo(x+k,y+k,x+k,y);c.closePath();c.fillStyle=fill;c.fill();if(border){c.strokeStyle=border;c.lineWidth=sw;c.stroke()}}
          function diamond(x,y,r,fill,outline){c.beginPath();c.moveTo(x,y-r*.73);c.lineTo(x+r,y);c.lineTo(x,y+r*.73);c.lineTo(x-r,y);c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=outline;c.lineWidth=2;c.stroke()}
          function flower(x,y,r,col){c.save();c.translate(x,y);for(let i=0;i<8;i++){c.save();c.rotate(i*Math.PI/4);c.beginPath();c.moveTo(0,-r*.10);c.bezierCurveTo(-r*.34,-r*.3,-r*.28,-r*.80,0,-r);c.bezierCurveTo(r*.28,-r*.80,r*.34,-r*.3,0,-r*.10);c.fillStyle=col;c.fill();c.strokeStyle='#e6c883';c.lineWidth=.9;c.stroke();c.restore()}c.beginPath();c.arc(0,0,r*.17,0,Math.PI*2);c.fillStyle=gold;c.fill();c.restore()}
          function corner(x,y,flipX,flipY){c.save();c.translate(x,y);c.scale(flipX,flipY);c.beginPath();c.moveTo(0,0);c.lineTo(230,0);c.bezierCurveTo(194,28,187,86,125,94);c.bezierCurveTo(119,158,65,161,0,230);c.closePath();c.fillStyle='#f3e7c7';c.fill();c.strokeStyle=gold;c.lineWidth=5;c.stroke();c.clip();c.strokeStyle=blue;c.lineWidth=7;c.beginPath();c.moveTo(5,206);c.bezierCurveTo(15,100,124,170,104,75);c.bezierCurveTo(90,14,145,34,218,6);c.stroke();for(const [a,b,r] of [[48,48,37],[128,32,28],[28,132,27],[91,89,18]])flower(a,b,r,blue);for(let i=0;i<5;i++){c.save();c.translate(53+i*23,157-i*27);c.rotate(-.8);c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-17,-18,0,-36);c.quadraticCurveTo(17,-18,0,0);c.fillStyle=green;c.fill();c.restore()}c.restore()}
          const bg=c.createLinearGradient(0,0,1080,1920);bg.addColorStop(0,'#fff9e9');bg.addColorStop(.58,'#f8f0db');bg.addColorStop(1,'#eee0bd');rect(0,0,W,H,bg);
          // Subtle paper grain, deterministic so exports are repeatable.
          c.save();c.globalAlpha=.065;let seed=2701;for(let i=0;i<16000;i++){seed=(seed*1664525+1013904223)>>>0;const x=seed%W;seed=(seed*1664525+1013904223)>>>0;const y=seed%H;rect(x,y,1+(seed%3),1,'#755727')}c.restore();
          c.strokeStyle=green;c.lineWidth=10;c.strokeRect(7,7,1066,1906);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(16,16,1048,1888);c.strokeStyle='#e3c88a';c.lineWidth=1;c.strokeRect(23,23,1034,1874);
          corner(20,20,1,1);corner(1060,20,-1,1);corner(20,1900,1,-1);corner(1060,1900,-1,-1);
          // Official artwork only — no recreated tournament wordmark.
          frame(238,34,604,168,deep,gold,5);
          frame(248,44,584,148,green,'#e1bd6e',1.5);
          if(!logo)throw Error('No se pudo cargar el logo oficial del Interclub');
          pic(logo,327,47,426,141);
          for(const [x,dir] of [[216,-1],[864,1]]){c.save();c.translate(x,125);c.scale(dir,1);c.strokeStyle=gold;c.lineWidth=2;c.beginPath();c.moveTo(0,55);c.quadraticCurveTo(45,0,21,-45);c.stroke();for(let j=0;j<6;j++){c.save();c.translate(5+j*4,45-j*16);c.rotate(-.6+j*.11);c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(20,-3,19,-22);c.quadraticCurveTo(1,-16,0,0);c.fillStyle=gold;c.fill();c.restore()}c.restore()}
          frame(370,207,340,36,'#e4be6e',gold,2);text('XV ANIVERSARIO',540,225,22,deep);
          frame(73,254,934,99,deep,gold,5);frame(82,263,916,81,green,'#e4be6e',1);
          flower(125,303,19,'#e7cc88');flower(955,303,19,'#e7cc88');
          fit('JORNADA '+sel.value,540,303,752,66,paper);
          text(clubs.length+' EQUIPOS  ·  '+matches.length+' ENFRENTAMIENTOS',540,382,29,deep);
          const rowStart=430,rowH=Math.min(78,Math.floor(1250/Math.max(1,matches.length)));
          text('LOCAL',250,414,16,green);text('VISITANTE',634,414,16,green);text('HORARIO',937,414,16,green);
          const schedule=(m)=>{
            const raw=String(m.date||'');
            const date=/^\d{4}-\d{2}-\d{2}/.test(raw)?raw.slice(0,10).split('-').reverse().join('/'):'';
            const val=String(m.time||m.scheduled_time||'');
            const tm=val.match(/^([01]\d|2[0-3]):[0-5]\d/)||raw.match(/[T ]([01]\d|2[0-3]):[0-5]\d/);
            const hour=tm?tm[0].replace(/^[T ]/,'')+' h':'';
            return {date,hour,confirmed:!!(date||hour)};
          };
          roundRect(35,rowStart-4,1010,matches.length*rowH+8,18,'#e9d8b5',gold,3);
          matches.forEach((m,i)=>{
            const y=rowStart+i*rowH,h=rowH-2,mid=y+h/2,sch=schedule(m),sz=Math.min(59,h-10);
            rect(41,y,998,h,i%2?'#f7ecd3':'#fff9eb');
            frame(49,mid-22,53,44,deep,gold,2);text(i+1,75,mid,25,paper);
            pic(pics.get(m.home),112,mid-sz/2,sz,sz);team(m.home,180,mid,239,Math.min(23,Math.floor(h*.30)));
            diamond(450,mid,28,deep,gold);text('VS',450,mid,17,paper);
            pic(pics.get(m.away),488,mid-sz/2,sz,sz);team(m.away,557,mid,257,Math.min(23,Math.floor(h*.30)));
            rect(823,y+8,1,h-16,'#c7a773');
            if(sch.confirmed){roundRect(835,mid-24,193,48,9,deep,gold,1.5);if(sch.date&&sch.hour){fit(sch.date,931,mid-10,174,19,paper);fit(sch.hour,931,mid+11,174,19,paper)}else fit(sch.date||sch.hour,931,mid,174,20,paper)}
            else{roundRect(835,mid-24,193,48,9,'#faf1dc',gold,1);text('Horario por',931,mid-9,17,ink,'center','600','Georgia');text('confirmar',931,mid+11,17,ink,'center','600','Georgia')}
            rect(41,y+h,998,1,'#c8a05b');
          });
          // Stylised Andalusian white-village frieze, decorative rather than a real location.
          const skyY=1693;
          c.save();c.beginPath();c.rect(25,skyY,1030,145);c.clip();
          c.beginPath();c.moveTo(25,1798);c.lineTo(25,1754);c.lineTo(180,1700);c.lineTo(300,1740);c.lineTo(410,1710);c.lineTo(540,1750);c.lineTo(670,1706);c.lineTo(850,1743);c.lineTo(1055,1698);c.lineTo(1055,1838);c.lineTo(25,1838);c.closePath();c.fillStyle='#b9c3a1';c.fill();
          c.beginPath();c.moveTo(25,1838);c.lineTo(25,1794);c.quadraticCurveTo(200,1749,395,1795);c.quadraticCurveTo(650,1746,1055,1778);c.lineTo(1055,1838);c.closePath();c.fillStyle='#648369';c.fill();
          for(let i=0;i<27;i++){const x=85+i*34,y=1780+(i*19%29),bw=28+(i*7%14),bh=22+(i*11%21);rect(x,y-bh,bw,bh,'#fff4d8');rect(x-1,y-bh,bw+2,4,'#a4793e');rect(x+5,y-12,4,7,'#466b54');rect(x+bw-10,y-12,4,7,'#466b54')}
          rect(518,1718,30,87,'#f7ebc7');rect(527,1730,12,16,green);c.beginPath();c.moveTo(512,1718);c.lineTo(533,1694);c.lineTo(554,1718);c.fillStyle='#ae8345';c.fill();
          c.restore();
          frame(152,1824,776,67,deep,gold,4);fit('Andalucía juega. Un solo Interclub.',540,1858,730,32,paper,'center','Georgia','700');
          cv.style.cssText='display:block;width:100%;max-width:480px;height:auto;margin:auto;border:1px solid #b69a52';
          d.querySelector('[data-preview]').replaceChildren(cv);canvas=cv;dl.disabled=false;const missing=clubs.filter(n=>!pics.get(n)).length;status.textContent=matches.length+' enfrentamientos · 2160 × 3840 px · Cerámica andaluza'+(missing?' · '+missing+' escudos no disponibles.':'');
        }catch(e){if(v===version)status.textContent='No se pudo preparar el cartel: '+e.message}
      };
      sel.addEventListener('change',preview);dl.onclick=()=>{if(!canvas)return;const r=sel.value;canvas.toBlob(blob=>{if(!blob){status.textContent='No se pudo exportar la imagen.';return}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Interclub-XV-Jornada-'+r+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)},'image/png')};d.querySelector('[data-close]').onclick=()=>d.close();d.addEventListener('close',()=>{version++;d.remove()});d.showModal();preview();
    };
    block.querySelector('button').onclick=()=>open(document.getElementById('round-filter')?.value);
    if(toolbar){const b=document.createElement('button');b.type='button';b.className='button button-ivory';b.textContent='Cartel de jornada';b.onclick=()=>open(document.getElementById('round-filter')?.value);toolbar.append(b)}
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

/* Calendario XV: vista de solo lectura de los encuentros oficiales. */
function renderOfficialCalendar(){
  const root=document.getElementById("calendario");
  if(!root || !state.live)return;
  if(root._calendarMatches===state.matches && root._calendarScheduled===state.scheduledMatches)return;
  root._calendarMatches=state.matches;root._calendarScheduled=state.scheduledMatches;
  const round=root.querySelector("[data-cal-round]"),club=root.querySelector("[data-cal-club]"),list=root.querySelector("[data-cal-list]"),status=root.querySelector("[data-cal-status]"),stats=root.querySelector("[data-cal-stats]");
  const all=[...(state.scheduledMatches||[]),...state.matches].sort((a,b)=>a.round-b.round||String(a.date||"9999").localeCompare(String(b.date||"9999"))||a.home.localeCompare(b.home,"es"));
  const rounds=[...new Set(all.map(m=>m.round))].sort((a,b)=>a-b);
  const names=[...new Set(all.flatMap(m=>[m.home,m.away]))].sort((a,b)=>a.localeCompare(b,"es"));
  const oldRound=round.value,oldClub=club.value;
  round.replaceChildren(new Option("Todas las jornadas","all"),...rounds.map(r=>new Option("Jornada "+r,String(r))));
  club.replaceChildren(new Option("Todos los clubes","all"),...names.map(n=>new Option(n,n)));
  if([...round.options].some(o=>o.value===oldRound))round.value=oldRound;
  if([...club.options].some(o=>o.value===oldClub))club.value=oldClub;
  const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d);
  const formatter=new Intl.DateTimeFormat("es-ES",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
  const dateLabel=d=>formatter.format(new Date(d+"T12:00:00Z"));
  const map=new Map(state.clubs.map(c=>[c.name,c]));
  const teams=new Map();
  const team=(name,side)=>{const key=side+"|"+name;if(!teams.has(key))teams.set(key,'<div class="ita-cal-team">'+crestMarkup(map.get(name))+'<span><small>'+side+'</small><b>'+escapeHTML(name)+'</b></span></div>');return teams.get(key)};
  let lastSelection=null;
  function paint(){
    const selection=round.value+"|"+club.value;if(selection===lastSelection)return;lastSelection=selection;
    const matches=all.filter(m=>(round.value==="all"||String(m.round)===round.value)&&(club.value==="all"||m.home===club.value||m.away===club.value));
    const dated=matches.filter(m=>validDate(m.date)).length;
    stats.innerHTML='<span><strong>'+matches.length+'</strong> cruces</span><span><strong>'+dated+'</strong> con fecha</span><span><strong>'+(matches.length-dated)+'</strong> pendientes de fecha</span>';
    status.textContent=matches.length===1?"1 encuentro":matches.length+" encuentros";
    if(!matches.length){list.innerHTML='<p class="ita-cal-empty">No hay encuentros para esta selección.</p>';return;}
    const groups=new Map();
    for(const m of matches){
      const date=validDate(m.date)?m.date:"pending",key=m.round+"|"+date;
      if(!groups.has(key))groups.set(key,{round:m.round,date,matches:[]});
      groups.get(key).matches.push(m);
    }
    list.innerHTML=[...groups.values()].map(g=>'<section class="ita-cal-group"><div class="ita-cal-grouphead"><div><small>JORNADA '+escapeHTML(g.round)+'</small><h3>'+escapeHTML(g.date==="pending"?"Fecha por confirmar":dateLabel(g.date))+'</h3></div><span>'+g.matches.length+' '+(g.matches.length===1?"cruce":"cruces")+'</span></div><div class="ita-cal-grid">'+g.matches.map(m=>'<article class="ita-cal-fixture"><div class="ita-cal-pair">'+team(m.home,"LOCAL")+'<strong class="ita-cal-vs">'+escapeHTML(storyGlobal(m))+'</strong>'+team(m.away,"VISITANTE")+'</div><div class="ita-cal-meta"><span>'+escapeHTML(storyStatus(m))+'</span><span>'+escapeHTML(m.time||m.scheduled_time||'Horario por confirmar')+'</span></div></article>').join("")+'</div></section>').join("");
  }
  round.onchange=paint;club.onchange=paint;
  root.querySelector("[data-cal-reset]").onclick=()=>{round.value=club.value="all";paint()};
  root.querySelector("[data-cal-details]").onclick=()=>{const r=document.getElementById("round-filter");if(r&&[...r.options].some(o=>o.value===round.value)){r.value=round.value;r.dispatchEvent(new Event("change"))}location.hash="enfrentamientos"};
  paint();
}
