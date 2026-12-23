import { useEffect } from "react";

type OpeningAnimationProps = {
  onComplete: () => void;
};

const letters = ["S", "A", "L", "V", "E"];

const OpeningAnimation = ({ onComplete }: OpeningAnimationProps) => {
  useEffect(() => {
    const timeout = window.setTimeout(onComplete, 3200);
    return () => window.clearTimeout(timeout);
  }, [onComplete]);

  return (
    <section className="book-intro" aria-label="Salve Maison introduction">
      <div className="book-intro__halo" aria-hidden="true" />
      <div className="book-intro__scene" aria-hidden="true">
        <div className="book-intro__cover book-intro__cover--left" />
        <div className="book-intro__spine" />
        <div className="book-intro__leaves" />
        {letters.map((letter, index) => (
          <div key={letter} className="book-intro__leaf" style={{ animationDelay: `${index * 0.28}s` }}>
            <span>{letter}</span>
          </div>
        ))}
        <div className="book-intro__cover book-intro__cover--right" />
      </div>
      <div className="book-intro__brand">
        <p>Salve Maison</p>
        <span>Luxury Mobile Spa & Wellness</span>
      </div>
      <button type="button" className="book-intro__skip" onClick={onComplete}>
        Skip intro
      </button>
    </section>
  );
};

export default OpeningAnimation;
