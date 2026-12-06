import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Bug,
  Calendar,
  CloudSun,
  Compass,
  Droplets,
  FlaskConical,
  Landmark,
  Leaf,
  Sprout,
  Tractor,
  TrendingUp,
  Users,
  Wheat,
} from "lucide-react";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#F2F2E7] text-[#12351A]">
      {/* Navigation */}
      <nav className="sticky top-0 z-50 border-b border-[#16591B]/10 bg-[#F2F2E7]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16591B] text-white shadow-sm">
              <Sprout size={23} />
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#12351A]">
                FarmSphere
              </h1>
              <p className="text-xs font-medium text-[#52715A]">
                Farmer-first agricultural hub
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-8 text-sm font-semibold text-[#12351A]/80 md:flex">
            <a href="#features" className="py-2 transition hover:text-[#16591B]">
              Features
            </a>
            <a href="#how-it-works" className="py-2 transition hover:text-[#16591B]">
              How it works
            </a>
            <a href="#community" className="py-2 transition hover:text-[#16591B]">
              Community
            </a>
          </div>

          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#16591B] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#124716] focus:outline-none focus:ring-2 focus:ring-[#16591B]/40"
          >
            Get Started
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="px-4 pb-16 pt-12 sm:px-6 lg:px-10 lg:pb-24 lg:pt-20">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2 lg:gap-14">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#16591B]/15 bg-white px-4 py-2 text-sm font-medium text-[#12351A] shadow-sm">
              <span className="h-2 w-2 rounded-full bg-[#1DE527]" />
              Multilingual Agricultural Information Platform
            </div>

            <h2 className="max-w-2xl text-4xl font-bold leading-[1.08] tracking-tight text-[#12351A] sm:text-5xl lg:text-6xl">
              Grow smarter.
              <span className="mt-1 block text-[#16591B]">Farm better.</span>
            </h2>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#52715A] sm:text-lg">
              FarmSphere brings live weather forecasts, mandi prices, crop
              disease guidance, soil health tools, government schemes, and
              expert support together in one simple, farmer-first platform.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/login"
                className="group inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#16591B] px-7 py-3.5 text-base font-semibold text-white shadow-md transition hover:bg-[#124716] focus:outline-none focus:ring-2 focus:ring-[#16591B]/40"
              >
                Start Farming Smarter
                <ArrowRight
                  size={19}
                  className="transition-transform group-hover:translate-x-1"
                />
              </Link>

              <a
                href="#features"
                className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#16591B]/25 bg-white px-7 py-3.5 text-base font-semibold text-[#16591B] transition hover:border-[#16591B]/40 hover:bg-[#F2F2E7]/40 focus:outline-none focus:ring-2 focus:ring-[#16591B]/30"
              >
                Explore FarmSphere
              </a>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-[#52715A]">
              <span className="flex items-center gap-2">
                <Leaf size={16} className="text-[#16591B]" />
                Farmer-first
              </span>
              <span className="flex items-center gap-2">
                <CloudSun size={16} className="text-[#16591B]" />
                Weather-aware
              </span>
              <span className="flex items-center gap-2">
                <Compass size={16} className="text-[#16591B]" />
                Guided farming modules
              </span>
            </div>
          </div>

          {/* Information Hub Preview Card */}
          <div className="mx-auto w-full max-w-xl">
            <div className="overflow-hidden rounded-2xl border border-[#16591B]/15 bg-white p-5 shadow-md">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F2F2E7] p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#16591B] text-white">
                    <Compass size={22} />
                  </div>

                  <div>
                    <p className="font-bold text-[#12351A]">Farmer Information Hub</p>
                    <p className="text-xs text-[#52715A]">
                      Select a topic for instant structured reports
                    </p>
                  </div>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#16591B] shadow-xs">
                  <span className="h-2 w-2 rounded-full bg-[#1DE527]" />
                  9 Modules
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 py-4 sm:grid-cols-3">
                {[
                  { icon: CloudSun, label: "Weather & Alerts" },
                  { icon: TrendingUp, label: "Mandi Prices" },
                  { icon: Bug, label: "Diseases & Pests" },
                  { icon: FlaskConical, label: "Soil & Fertilizer" },
                  { icon: Calendar, label: "Crop Calendar" },
                  { icon: Droplets, label: "Irrigation" },
                  { icon: Landmark, label: "Govt Schemes" },
                  { icon: BookOpen, label: "Practices" },
                  { icon: Wheat, label: "Harvest & Storage" },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex flex-col items-start gap-2.5 rounded-xl border border-[#16591B]/12 bg-[#F2F2E7]/40 p-3.5 text-left transition hover:border-[#16591B]/30 hover:bg-white hover:shadow-xs"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#16591B]/10 text-[#16591B]">
                        <Icon size={17} />
                      </div>
                      <span className="text-xs font-semibold text-[#12351A]">
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              <Link
                href="/login"
                className="flex min-h-[48px] items-center justify-between rounded-xl bg-[#16591B] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#124716] focus:outline-none focus:ring-2 focus:ring-[#16591B]/40"
              >
                <span>Open Farmer Information Hub</span>
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-y border-[#16591B]/10 bg-white px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#16591B]">
              Everything in one place
            </p>

            <h3 className="mt-3 text-3xl font-bold tracking-tight text-[#12351A] sm:text-4xl">
              Your farm. Your data. Your decisions.
            </h3>

            <p className="mt-4 text-base leading-relaxed text-[#52715A] sm:text-lg">
              FarmSphere connects the information farmers need every day and
              turns it into practical, easy-to-understand guidance.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <FeatureCard
              icon={<Compass size={22} />}
              title="Guided Information Hub"
              description="Select a farming topic, enter crop or location details, and get a structured report."
            />

            <FeatureCard
              icon={<CloudSun size={22} />}
              title="Weather"
              description="Understand weather conditions and receive useful alerts."
            />

            <FeatureCard
              icon={<TrendingUp size={22} />}
              title="Market Insights"
              description="Stay informed about agricultural market information."
            />

            <FeatureCard
              icon={<Users size={22} />}
              title="Expert Support"
              description="Connect with agricultural consultants when you need help."
            />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section
        id="how-it-works"
        className="bg-[#F2F2E7] px-4 py-16 sm:px-6 lg:px-10 lg:py-24"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#16591B]">
              Simple by design
            </p>

            <h3 className="mt-3 text-3xl font-bold tracking-tight text-[#12351A] sm:text-4xl">
              Farming support, without the complexity.
            </h3>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            <Step
              number="01"
              icon={<Tractor size={22} />}
              title="Tell us about your farm"
              description="Create your farm profile and add the crops and information that matter to you."
            />

            <Step
              number="02"
              icon={<Compass size={22} />}
              title="Choose a farming topic"
              description="Select weather, mandi prices, crop diseases, soil guidance, or schemes for a structured report."
            />

            <Step
              number="03"
              icon={<Wheat size={22} />}
              title="Make better decisions"
              description="Use insights, weather, markets, experts, and agricultural knowledge to plan ahead."
            />
          </div>
        </div>
      </section>

      {/* Community CTA */}
      <section id="community" className="px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-2xl bg-[#16591B] px-6 py-12 text-white shadow-md sm:px-12 lg:px-16 lg:py-14">
          <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9BE7A0]">
                Built for farmers
              </p>

              <h3 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
                Technology should make farming easier, not harder.
              </h3>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">
                FarmSphere is designed to put useful agricultural intelligence
                into the hands of farmers in a simple and accessible way.
              </p>
            </div>

            <Link
              href="/login"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-base font-semibold text-[#16591B] shadow-sm transition hover:bg-[#F2F2E7] focus:outline-none focus:ring-2 focus:ring-white/50"
            >
              Join FarmSphere
              <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#16591B]/10 bg-[#F2F2E7] px-4 py-8 sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 text-sm text-[#52715A] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 font-semibold text-[#16591B]">
            <Sprout size={18} />
            FarmSphere AI
          </div>

          <p>Smart technology for better farming.</p>
        </div>
      </footer>
    </main>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="group rounded-2xl border border-[#16591B]/12 bg-[#F2F2E7]/50 p-6 transition duration-200 hover:border-[#16591B]/30 hover:bg-white hover:shadow-md">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#4FC3F7]/20 text-[#16591B]">
        {icon}
      </div>

      <h4 className="mt-5 text-lg font-bold text-[#12351A]">{title}</h4>

      <p className="mt-2 text-sm leading-relaxed text-[#52715A]">
        {description}
      </p>
    </div>
  );
}

function Step({
  number,
  icon,
  title,
  description,
}: {
  number: string;
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-[#16591B]/12 bg-white p-7 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#16591B] text-white">
          {icon}
        </div>

        <span className="text-4xl font-bold text-[#16591B]/15">
          {number}
        </span>
      </div>

      <h4 className="mt-6 text-lg font-bold text-[#12351A]">{title}</h4>

      <p className="mt-2.5 text-sm leading-relaxed text-[#52715A]">
        {description}
      </p>
    </div>
  );
}