import { profile, about, stats, projects, moreProjects, experience, skills, education, awards, certs, languages } from './content.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BASE = import.meta.env.BASE_URL;

export function renderSections() {
  document.querySelector('#hero-text').innerHTML = `
    <p class="kicker">${esc(profile.title)}</p>
    <p class="line">${esc(profile.oneLiner)}</p>
    <div class="cta">
      <a class="btn primary" href="#work">See my work</a>
      <a class="btn" href="#contact">Hire me for Feb 2027</a>
    </div>`;

  document.querySelector('#site').innerHTML = `
  <section id="about" class="band">
    <div class="wrap split">
      <div>
        <h2>The developer behind the film</h2>
        ${about.map(p => `<p>${esc(p)}</p>`).join('')}
        <p class="avail"><span class="dot"></span>${esc(profile.availability)}</p>
      </div>
      <ul class="stats">${stats.map(s => `<li><b>${esc(s.n)}</b><span>${esc(s.l)}</span></li>`).join('')}</ul>
    </div>
  </section>

  <section id="work" class="band dark">
    <div class="wrap">
      <h2>Selected work</h2>
      <div class="projects">
        ${projects.map(p => `
        <article class="proj${p.feature ? ' feature' : ''}">
          <div class="shot" style="--img:url('${new URL(`${BASE}img/${p.img}`, document.baseURI).href}')"><img class="ico" src="${BASE}img/${esc(p.img.replace('proj-', 'icon-').replace('.jpg', '.webp'))}" alt="" loading="lazy" decoding="async"><span>${esc(p.reelName || p.name)}</span></div>
          <div class="body">
            <p class="meta">${esc(p.tag)} · ${esc(p.year)}</p>
            <h3>${esc(p.name)}</h3>
            <p>${esc(p.text)}</p>
            <ul class="chips">${p.stack.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
          </div>
        </article>`).join('')}
      </div>
      <h3 class="more-h">Also built</h3>
      <ul class="more">${moreProjects.map(m => `<li>${esc(m)}</li>`).join('')}</ul>
    </div>
  </section>

  <section id="experience" class="band">
    <div class="wrap">
      <h2>Experience</h2>
      <ol class="timeline">
        ${experience.map(e => `
        <li><time>${esc(e.when)}</time><div><h3>${esc(e.role)} <span>· ${esc(e.org)}</span></h3>${e.text ? `<p>${esc(e.text)}</p>` : ''}</div></li>`).join('')}
      </ol>
    </div>
  </section>

  <section id="skills" class="band dark">
    <div class="wrap">
      <h2>Toolkit</h2>
      <div class="skills">
        ${skills.map(s => `<div class="sk"><h3>${esc(s.k)}</h3><ul class="chips">${s.v.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}
      </div>
    </div>
  </section>

  <section id="more" class="band">
    <div class="wrap grid3">
      <div>
        <h2>Education</h2>
        ${education.map(e => `<div class="edu"><h3>${esc(e.what)}</h3><p>${esc(e.where)} · ${esc(e.when)}</p><p class="note">${esc(e.note)}</p></div>`).join('')}
        <h2 class="mt">Languages</h2>
        <ul class="langs">${languages.map(l => `<li><span>${esc(l.l)}</span><i style="--p:${l.p}%"></i><b>${esc(l.v)}</b></li>`).join('')}</ul>
      </div>
      <div>
        <h2>Awards</h2>
        <ul class="list">${awards.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
      </div>
      <div>
        <h2>Certifications</h2>
        <ul class="list">${certs.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
      </div>
    </div>
  </section>

  <section id="contact" class="band finale">
    <div class="wrap">
      <p class="coming">Ghassen Jdidi will join your team</p>
      <h2 class="date">February 2027</h2>
      <p class="lead">${esc(profile.availability)}</p>
      <div class="cta">
        <a class="btn primary" href="mailto:${esc(profile.email)}">${esc(profile.email)}</a>
        <a class="btn" href="${esc(profile.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>
        <a class="btn" href="${esc(profile.github)}" target="_blank" rel="noopener">GitHub</a>
        <a class="btn" href="${BASE}${esc(profile.cv)}" target="_blank" rel="noopener">Download CV</a>
      </div>
      <p class="small">${esc(profile.location)} · ${esc(profile.phone)}</p>
    </div>
  </section>
  <footer class="foot"><div class="wrap"><span>© 2026 Ghassen Jdidi</span><button id="replay" type="button">Replay the intro (R)</button></div></footer>`;

  // reveal on scroll
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  document.querySelectorAll('.band h2, .proj, .timeline li, .sk, .stats li, .edu, .langs li, .list li').forEach(el => { el.classList.add('rv'); io.observe(el); });

  // the 3D icons lean toward the pointer
  if (matchMedia('(hover: hover)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('.proj .shot').forEach(shot => {
      shot.addEventListener('pointermove', e => {
        const r = shot.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        shot.style.setProperty('--ry', `${(x * 22).toFixed(1)}deg`); shot.style.setProperty('--rx', `${(-y * 14).toFixed(1)}deg`);
      });
      shot.addEventListener('pointerleave', () => { shot.style.removeProperty('--ry'); shot.style.removeProperty('--rx'); });
    });
  }
}
