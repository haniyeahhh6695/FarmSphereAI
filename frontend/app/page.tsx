import Link from "next/link";
import {
  ArrowRight,
  CloudSun,
  Leaf,
  MessageCircle,
  Mic,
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
      <nav className="sticky top-0 z-50 border-b border-white/50 bg-[#F2F2E7]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4 lg:px-10">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#16591B] text-white shadow-lg">
              <Sprout size={24} />
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-tight">
                FarmSphere
              </h1>
              <p className="text-xs font-medium text-[#52715A]">
                AI for smarter farming
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-8 text-sm font-medium md:flex">
            <a href="#features" className="transition hover:text-[#16591B]">
              Features
            </a>
            <a href="#how-it-works" className="transition hover:text-[#16591B]">
              How it works
            </a>
            <a href="#community" className="transition hover:text-[#16591B]">
              Community
            </a>
          </div>

          <Link
            href="/login"
            className="rounded-full bg-[#16591B] px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:bg-[#124716]"
          >
            Get Started
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden px-6 pb-20 pt-16 lg:px-10 lg:pb-28 lg:pt-24">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[#4FC3F7]/20 blur-3xl" />
        <div className="absolute -bottom-40 -left-32 h-96 w-96 rounded-full bg-[#1DE527]/10 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-2">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/60 px-4 py-2 text-sm font-medium shadow-sm backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-[#1DE527]" />
              AI-powered agriculture platform
            </div>

            <h2 className="max-w-3xl text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
              Grow smarter.
              <span className="block text-[#16591B]">Farm better.</span>
            </h2>

            <p className="mt-7 max-w-xl text-lg leading-8 text-[#52715A]">
              FarmSphere brings AI-powered farming assistance, weather
              insights, market information, agricultural knowledge, and expert
              support together in one simple platform.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/login"
                className="group flex items-center justify-center gap-2 rounded-full bg-[#16591B] px-7 py-4 font-semibold text-white shadow-xl transition hover:-translate-y-1 hover:bg-[#124716]"
              >
                Start Farming Smarter
                <ArrowRight
                  size={19}
                  className="transition-transform group-hover:translate-x-1"
                />
              </Link>

              <a
                href="#features"
                className="flex items-center justify-center rounded-full border border-[#16591B]/20 bg-white/60 px-7 py-4 font-semibold text-[#16591B] backdrop-blur transition hover:bg-white"
              >
                Explore FarmSphere
              </a>
            </div>

            <div className="mt-9 flex flex-wrap gap-x-7 gap-y-3 text-sm text-[#52715A]">
              <span className="flex items-center gap-2">
                <Leaf size={16} />
                Farmer-first
              </span>
              <span className="flex items-center gap-2">
                <CloudSun size={16} />
                Weather-aware
              </span>
              <span className="flex items-center gap-2">
                <MessageCircle size={16} />
                AI assistance
              </span>
            </div>
          </div>

          {/* AI Assistant Card */}
          <div className="relative mx-auto w-full max-w-xl">
            <div className="absolute inset-0 rounded-[2rem] bg-[#4FC3F7]/20 blur-2xl" />

            <div className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-white/65 p-5 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between rounded-2xl bg-[#F2F2E7] p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16591B] text-white">
                    <Sprout size={22} />
                  </div>

                  <div>
                    <p className="font-bold">FarmSphere AI</p>
                    <p className="text-xs text-[#52715A]">
                      Your farming assistant
                    </p>
                  </div>
                </div>

                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#16591B]">
                  <span className="h-2 w-2 rounded-full bg-[#1DE527]" />
                  Online
                </span>
              </div>

              <div className="space-y-4 p-5">
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-[#F2F2E7] p-4 text-sm leading-6 text-[#12351A]">
                  Namaste! 🌱 How can I help you with your crop health, weather decisions, or farming practices today?
                </div>

                <div className="ml-auto max-w-[80%] rounded-2xl rounded-tr-sm bg-[#16591B] p-4 text-sm leading-6 text-white">
                  What should I know before planting my tomato crop?
                </div>

                <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-[#F2F2E7] p-4 text-sm leading-6 text-[#12351A]">
                  I can help you understand your soil type, irrigation schedule, weather advisories, and fertilizer requirements.
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-[#16591B]/10 bg-white/80 p-3">
                <div className="flex-1 text-sm text-[#52715A]">
                  Ask your farming question...
                </div>

                <Link
                  href="/login"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#4FC3F7]/20 text-[#16591B] transition hover:scale-105"
                  aria-label="Voice input"
                >
                  <Mic size={18} />
                </Link>

                <Link
                  href="/login"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#16591B] text-white transition hover:scale-105"
                  aria-label="Send message"
                >
                  <ArrowRight size={18} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="bg-white px-6 py-20 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#16591B]">
              Everything in one place
            </p>

            <h3 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
              Your farm. Your data. Your decisions.
            </h3>

            <p className="mt-5 text-lg leading-8 text-[#52715A]">
              FarmSphere connects the information farmers need every day and
              turns it into practical, easy-to-understand guidance.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <FeatureCard
              icon={<MessageCircle />}
              title="AI Assistant"
              description="Ask questions about crops, farming practices, and your farm."
            />

            <FeatureCard
              icon={<CloudSun />}
              title="Weather"
              description="Understand weather conditions and receive useful alerts."
            />

            <FeatureCard
              icon={<TrendingUp />}
              title="Market Insights"
              description="Stay informed about agricultural market information."
            />

            <FeatureCard
              icon={<Users />}
              title="Expert Support"
              description="Connect with agricultural consultants when you need help."
            />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section
        id="how-it-works"
        className="bg-[#F2F2E7] px-6 py-20 lg:px-10"
      >
        <div className="mx-auto max-w-7xl">
          <div className="text-center">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#16591B]">
              Simple by design
            </p>

            <h3 className="mt-3 text-4xl font-bold tracking-tight">
              Farming support, without the complexity.
            </h3>
          </div>

          <div className="mt-14 grid gap-6 md:grid-cols-3">
            <Step
              number="01"
              icon={<Tractor />}
              title="Tell us about your farm"
              description="Create your farm profile and add the crops and information that matter to you."
            />

            <Step
              number="02"
              icon={<MessageCircle />}
              title="Ask FarmSphere"
              description="Use the AI assistant to get practical answers whenever you need them."
            />

            <Step
              number="03"
              icon={<Wheat />}
              title="Make better decisions"
              description="Use insights, weather, markets, experts, and agricultural knowledge to plan ahead."
            />
          </div>
        </div>
      </section>

      {/* Community CTA */}
      <section id="community" className="px-6 py-20 lg:px-10">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#16591B] px-7 py-14 text-white shadow-2xl sm:px-12 lg:px-16">
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#9BE7A0]">
                Built for farmers
              </p>

              <h3 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
                Technology should make farming easier, not harder.
              </h3>

              <p className="mt-5 max-w-2xl text-lg leading-8 text-white/75">
                FarmSphere is designed to put useful agricultural intelligence
                into the hands of farmers in a simple and accessible way.
              </p>
            </div>

            <Link
              href="/login"
              className="flex items-center justify-center gap-2 rounded-full bg-white px-7 py-4 font-semibold text-[#16591B] transition hover:-translate-y-1"
            >
              Join FarmSphere
              <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#16591B]/10 bg-[#F2F2E7] px-6 py-8 lg:px-10">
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
    <div className="group rounded-3xl border border-[#16591B]/10 bg-[#F2F2E7]/70 p-6 transition duration-300 hover:-translate-y-1 hover:bg-white hover:shadow-xl">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#4FC3F7]/20 text-[#16591B]">
        {icon}
      </div>

      <h4 className="mt-5 text-xl font-bold">{title}</h4>

      <p className="mt-2 text-sm leading-6 text-[#52715A]">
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
    <div className="rounded-3xl border border-white/70 bg-white/60 p-7 shadow-sm backdrop-blur-xl">
      <div className="flex items-center justify-between">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#16591B] text-white">
          {icon}
        </div>

        <span className="text-4xl font-bold text-[#16591B]/10">
          {number}
        </span>
      </div>

      <h4 className="mt-7 text-xl font-bold">{title}</h4>

      <p className="mt-3 text-sm leading-6 text-[#52715A]">
        {description}
      </p>
    </div>
  );
}