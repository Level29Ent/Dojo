import { useState } from "react";
import { createPortal } from "react-dom";
import { counterTo, MOVE_ICON, MOVES, type Move } from "./rps";

export function Tutorial({ onClose, onFight }: { onClose(): void; onFight?: () => void }) {
  const [step, setStep] = useState(0);
  const [message, setMessage] = useState("");
  const answer = (m: Move) => {
    if (step === 0) {
      if (m === counterTo("rock")) { setStep(1); setMessage(""); }
      else setMessage("Rock crushes Scissors. Paper wraps Rock. Try Paper.");
    }
  };
  return createPortal(
    <section className="expansion-screen dojo-dialog tutorial-dialog" role="dialog" aria-modal="true" aria-label="How to play">
      <header className="dojo-dialog-header">
        <div><span className="dojo-kicker">FIRST LESSON · {step + 1} OF 3</span><h1>{["Read your opponent", "Watch for bluffs", "Win the match"][step]}</h1></div>
        <button type="button" onClick={onFight ?? onClose}>SKIP TUTORIAL</button>
      </header>
      {step === 0 && <div className="tutorial-body">
        <div className="tutorial-card"><div className="tutorial-hand">{MOVE_ICON.rock}</div><strong>Brick Fist Bao clenches his knuckles</strong><p>This tell suggests Rock. Bao's tells are usually honest.</p></div>
        <div className="tutorial-card"><p>Rock beats Scissors. Scissors beats Paper. Paper beats Rock.</p><strong>Choose the hand that beats Rock.</strong>
          <div className="tutorial-moves">{MOVES.map(m => <button key={m} type="button" aria-label={"Tutorial " + m} onClick={() => answer(m)}>{MOVE_ICON[m]}<span>{m.toUpperCase()}</span></button>)}</div>
          <p role="status" className="tutorial-message">{message}</p>
        </div>
      </div>}
      {step === 1 && <div className="tutorial-body">
        <div className="tutorial-card"><div className="tutorial-hand">👁</div><strong>Every master has a different style</strong><p>Your opponent chooses before the round begins. The fight screen tells you how often that master's tells are true. Fox Jun usually bluffs.</p></div>
        <div className="tutorial-card"><p><b>Peek</b> reveals the opponent's hand. You get one free Peek per match.</p><p><b>Guard</b> turns a losing round into a draw once per match. Unlock it at level 3 or through training.</p><p><b>Parry</b> can be armed once per match during the final beat. It turns a tie into a win.</p>
          <button type="button" onClick={() => setStep(2)}>GOT IT</button></div>
      </div>}
      {step === 2 && <div className="tutorial-body">
        <div className="tutorial-card"><div className="tutorial-hand">🏆</div><strong>First to three points wins</strong><p>Choose a hand before SHOOT! You can change your choice until time runs out. No choice loses the round.</p></div>
        <div className="tutorial-card"><p>In the main ladder, ties are draws. In Tower, Daily, and Rescue, a tie starts a one-second Clash.</p><p>You can pause and save your match at any time, then continue from the main menu.</p>
          <div className="dojo-actions">{onFight && <button type="button" className="dojo-primary" onClick={onFight}>START FIRST FIGHT</button>}<button type="button" onClick={onClose}>DONE</button></div>
        </div>
      </div>}
    </section>, document.body);
}
