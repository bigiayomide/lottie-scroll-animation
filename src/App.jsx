import "./App.css";
import ScrollScrub from "./ScrollScrub.jsx";

export default function App() {
  return (
    <>
      <ScrollScrub />
      <div className="below">
        <div className="below-inner">
          <h2>Debug spacer — content after animation</h2>
          <p>
            Use this area to confirm the page continues after the animation.
          </p>
          <ul>
            <li>Ayden</li>
            <li>Bridger Retry</li>
            <li>World Pay</li>
          </ul>
        </div>
      </div>
    </>
  );
}
