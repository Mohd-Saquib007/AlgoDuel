import Hero from "../../components/landing/Hero/Hero";
import Features from "../../components/landing/Features/Features";
import HowItWorks from "../../components/landing/HowItWorks/HowItWorks";
import CTA from "../../components/landing/CTA/CTA";

function LandingPage() {
  return (
    <div className="bg-[#0A0A0A] text-[#EDEDED] overflow-hidden">
      <Hero />
      <Features />
      <HowItWorks />
      <CTA />
    </div>
  );
}

export default LandingPage;
