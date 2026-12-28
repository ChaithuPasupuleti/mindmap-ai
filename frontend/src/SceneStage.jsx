const CSS = `
.stage { margin-top: 16px; }
.lane { position: relative; height: 70px; }
.parcel { position: absolute; top: 0; transform: translateX(-50%); text-align: center;
  white-space: nowrap; transition: left 0.3s linear; }
.cast { position: relative; height: 112px; }
.actor { position: absolute; top: 0; transform: translateX(-50%); width: 23%; max-width: 120px;
  padding: 8px 2px; border-radius: 14px; border: 2px solid rgba(255,255,255,0.15);
  background: rgba(255,255,255,0.07); transition: opacity 0.5s; }
.actor .face { display: block; font-size: 40px; }
.actor small { display: block; font-size: 12px; overflow-wrap: anywhere; }
.actor.got { border-color: #4ade80; }
.actor.working .face { animation: bob 0.8s ease-in-out infinite; }
.actor.broken { border-color: #f87171; background: rgba(248,113,113,0.2); }
.actor.broken .face { animation: shake 0.5s linear infinite; }
.teacher { display: block; margin: 8px auto 0; }
.mouth { transform-box: fill-box; transform-origin: center; }
.talking .mouth { animation: talk 0.28s ease-in-out infinite alternate; }
.paused * { animation-play-state: paused !important; }
@keyframes talk { from { transform: scaleY(0.3); } to { transform: scaleY(1.6); } }
@keyframes bob { 50% { transform: translateY(-6px); } }
@keyframes shake { 25% { transform: rotate(-8deg); } 75% { transform: rotate(8deg); } }
@media (prefers-reduced-motion: reduce) { .stage * { animation: none !important; } }
`;

function Teacher({ talking }) {
  return (
    <svg className={talking ? "teacher talking" : "teacher"} width="90" height="100"
      viewBox="0 0 90 100" role="img" aria-label="Teacher">
      <path d="M12 100 Q14 70 45 70 Q76 70 78 100 Z" fill="#6366f1" />
      <path d="M12 72 Q4 4 45 6 Q86 4 78 72 Z" fill="#2b1d16" />
      <circle cx="45" cy="40" r="30" fill="#f2c094" />
      <path d="M15 38 Q14 6 45 8 Q76 6 75 38 Q62 18 45 22 Q26 20 15 38 Z" fill="#2b1d16" />
      <g fill="none" stroke="#1e293b" strokeWidth="2">
        <circle cx="34" cy="40" r="8" />
        <circle cx="56" cy="40" r="8" />
        <path d="M42 40 H48" />
      </g>
      <circle cx="34" cy="40" r="2.5" fill="#1e293b" />
      <circle cx="56" cy="40" r="2.5" fill="#1e293b" />
      <ellipse className="mouth" cx="45" cy="57" rx="7" ry="4" fill="#7f1d1d" />
    </svg>
  );
}

export default function SceneStage({ scene, progress, playing }) {
  // Videos saved before this update have no actors, so these may be missing
  const actors = (scene.actors ?? []).slice(0, 4);
  const actions = (scene.actions ?? []).filter(
    (a) => actors[a.from_actor] && actors[a.to_actor]
  );
  const place = (i) => ((i + 0.5) / actors.length) * 100;

   // Each movement gets an equal share of the narration
  const step = 1 / Math.max(actions.length, 1);
  const current = Math.min(Math.floor(progress / step), actions.length - 1);
  const action = actions[current];
  const moved = action ? Math.min(((progress - current * step) / step) * 1.4, 1) : 0;

  return (
    <div className={playing ? "stage" : "stage paused"}>
      <style>{CSS}</style>
      {actors.length > 0 && (
        <>
          <div className="lane">
            {action && (
              <div
                key={current}
                className="parcel"
                style={{
                  left: `${place(action.from_actor) + (place(action.to_actor) - place(action.from_actor)) * moved}%`,
                }}
              >
                <div style={{ fontSize: 34 }}>{action.item}</div>
                <small>{action.label}</small>
              </div>
            )}
          </div>
          <div className="cast">
            {actors.map((actor, i) => {
              const got = action && action.to_actor === i && moved === 1;
              return (
                <div
                  key={i}
                  className={`actor ${actor.state}${got ? " got" : ""}`}
                  style={{ left: `${place(i)}%`, opacity: progress >= i * 0.07 ? 1 : 0 }}
                >
                  <span className="face">{actor.emoji}</span>
                  <small>{actor.state === "broken" ? "⚠️ " : ""}{actor.name}</small>
                </div>
              );
            })}
          </div>
        </>
      )}
      <Teacher talking={playing} />
    </div>
  );
}