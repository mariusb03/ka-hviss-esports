import Navigation from "./components/Navigation";
import Hero from "./components/Hero";
import Team from "./components/Team";
import Matches from "./components/Matches";
import ReplayReview from "./components/ReplayReview";
import About from "./components/About";
import Footer from "./components/Footer";
import "./Nupix.css";

function App() {
  return (
    <>
      <a className="skip-link" href="#matches">Skip to matches</a>
      <Navigation />

      <main>
        <Hero />
        <Matches />
        <ReplayReview />
        <Team />
        <About />
      </main>

      <Footer />
    </>
  );
}

export default App;
