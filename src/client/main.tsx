import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";

type Theme = "light" | "dark";

const recentItems = [
  { title: "Beach editorial", type: "Imagem", time: "Hoje · 22:41", tone: "warm" },
  { title: "Lifestyle indoor", type: "Imagem", time: "Hoje · 20:08", tone: "neutral" },
  { title: "TikTok Shop", type: "Projeto", time: "Ontem · 18:32", tone: "light" },
];

function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("majustudio-theme");
    return saved === "dark" ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("majustudio-theme", theme);
  }, [theme]);

  return (
    <>
      <div className="shell">
        <header className="header">
          <div className="brand">MAJUSTUDIO</div>

          <nav className="nav" aria-label="Navegação principal">
            <button className="active" type="button">Home</button>
            <button type="button">Projetos</button>
            <button type="button">Biblioteca</button>
            <button type="button">DNA Maju</button>
          </nav>

          <div className="headerRight">
            <button
              className="themeToggle"
              type="button"
              aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
              aria-pressed={theme === "dark"}
              onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}
            >
              <span className="themeKnob" aria-hidden="true">
                {theme === "dark" ? "☾" : "☼"}
              </span>
            </button>

            <div className="profile">
              <div className="avatar" aria-hidden="true" />
              <span>majuandrade</span>
            </div>
          </div>
        </header>

        <main>
          <section className="hero">
            <div className="kicker"><span className="dot" /> CREATIVE AI STUDIO</div>
            <h1>Crie com menos ruído. Controle mais.</h1>
            <p>
              Um espaço visual para transformar referências em imagens, projetos
              e identidade — com a MAJU no centro do processo.
            </p>

            <div className="composer">
              <textarea
                aria-label="Descrição da criação"
                placeholder="O que vamos criar hoje?"
                disabled
              />
              <div className="composerFooter">
                <div className="toolRow">
                  <button className="pill" type="button" disabled>＋ Referência</button>
                  <button className="pill" type="button" disabled>9:16</button>
                  <button className="pill" type="button" disabled>MAJU</button>
                  <button className="pill" type="button" disabled>Modelo</button>
                </div>
                <button className="createBtn" type="button" disabled>Criar →</button>
              </div>
            </div>
          </section>

          <section className="section">
            <div className="sectionHead">
              <div>
                <div className="eyebrow">CONTINUE CRIANDO</div>
                <h2>Seu trabalho recente</h2>
              </div>
              <button className="textLink" type="button" disabled>Ver todos →</button>
            </div>

            <div className="gridMain">
              <article className="card big">
                <div>
                  <div className="cardTitle">Editorial Verão</div>
                  <div className="cardSub">Último projeto aberto · atualizado hoje</div>
                </div>
                <div className="projectPreview" aria-label="Imagem final mais recente do projeto" />
              </article>

              <article className="card">
                <div>
                  <div className="cardTitle">Biblioteca</div>
                  <div className="cardSub">Assets, referências e imagens aprovadas.</div>
                </div>
                <div>
                  <div className="stat">142</div>
                  <div className="miniMeta"><span>assets</span><span>↗</span></div>
                </div>
              </article>

              <article className="card">
                <div>
                  <div className="cardTitle">DNA Maju</div>
                  <div className="cardSub">Identidade visual, rosto, corpo e autoridades.</div>
                </div>
                <div>
                  <div className="stat">01</div>
                  <div className="miniMeta"><span>identidade principal</span><span>↗</span></div>
                </div>
              </article>
            </div>
          </section>

          <section className="section">
            <div className="sectionHead">
              <div>
                <div className="eyebrow">RECENTES</div>
                <h2>Últimas criações</h2>
              </div>
              <button className="textLink" type="button" disabled>Abrir biblioteca →</button>
            </div>

            <div className="activity">
              {recentItems.map((item) => (
                <article className="activityCard" key={item.title}>
                  <div
                    className={`thumb ${item.tone}`}
                    aria-label={`Imagem final: ${item.title}`}
                  />
                  <span className="tag">{item.type}</span>
                  <h3>{item.title}</h3>
                  <div className="cardSub">{item.time}</div>
                </article>
              ))}
            </div>
          </section>
        </main>

        <footer className="footerNote">MAJUSTUDIO</footer>
      </div>

      <nav className="mobileNav" aria-label="Navegação mobile">
        <button className="active" type="button" aria-label="Home">⌂</button>
        <button type="button" aria-label="Criar">✦</button>
        <button type="button" aria-label="Biblioteca">▦</button>
        <button type="button" aria-label="DNA Maju">◉</button>
      </nav>
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
