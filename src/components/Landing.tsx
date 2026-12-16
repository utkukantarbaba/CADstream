import Image from "next/image";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";

const FEATURES = [
  {
    title: "Canlı 3D assembly",
    body: "Onshape'te kaydedilen her değişiklikten sonra robotun güncel hali otomatik olarak gelir. Döndür, yakınlaş, incele.",
  },
  {
    title: "Parçaya iğneli notlar",
    body: "Modelin üzerinde bir noktaya tıkla, not, soru ya da tavsiye bırak. Takım arkadaşların yanıtlasın, çözülünce işaretle.",
  },
  {
    title: "Gelişim zaman çizelgesi",
    body: "Robotun eski hallerine kaydırıcıyla geri dön, tasarımın haftalar içinde nasıl değiştiğini gör.",
  },
  {
    title: "Ücretsiz Onshape ile uyumlu",
    body: "Ücretsiz Onshape hesabının yıllık API hakkını korumak için güncellemeler akıllıca sınırlanır.",
  },
];

const STEPS = [
  { n: "1", title: "Proje oluştur", body: "Hesabını aç, robotun için bir proje oluştur." },
  { n: "2", title: "Onshape'i bağla", body: "Assembly bağlantısını ve Onshape API anahtarlarını bir kez gir." },
  { n: "3", title: "Takımı davet et", body: "Davet kodunu paylaş, herkes aynı robotu aynı anda görsün." },
];

export function Landing() {
  return (
    <div className="min-h-full">
      <TopBar />
      <main>
        <section className="mx-auto max-w-6xl px-4 pb-10 pt-14 text-center sm:pt-20">
          <span className="chip">FRC takımları için</span>
          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Robotunuzun CAD&apos;i, tüm takımın ekranında.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-500 sm:text-lg">
            CADstream, Onshape&apos;teki robot assembly&apos;nizi canlı bir 3D görüntüye çevirir. Takım üyeleri
            Onshape açmadan robotu inceler, parçaların üzerine notlar ve sorular bırakır.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Link href="/login?mode=signup" className="btn-primary px-5 py-2.5">Ücretsiz başla</Link>
            <Link href="/login" className="btn px-5 py-2.5">Giriş yap</Link>
          </div>
          <BrowserFrame className="mx-auto mt-14 max-w-5xl">
            <Image src="/screens/workspace.jpg" alt="CADstream proje sayfası: ortada robotun 3D görüntüsü, sağda takım notları"
              width={1600} height={1038} priority className="h-auto w-full" />
          </BrowserFrame>
        </section>

        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title}>
                <h3 className="font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-2xl font-bold tracking-tight">Örnek görüntüler</h2>
          <p className="mt-2 text-center text-sm text-slate-500">Gerçek bir FRC robotunun CADstream&apos;deki hali.</p>
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <figure>
              <BrowserFrame>
                <Image src="/screens/model.jpg" alt="Robot assembly'sinin yakından 3D görüntüsü" width={1200} height={800} className="h-auto w-full" />
              </BrowserFrame>
              <figcaption className="mt-3 text-sm text-slate-500">Assembly, Onshape&apos;teki yerleşimiyle birebir görünür.</figcaption>
            </figure>
            <figure>
              <BrowserFrame>
                <Image src="/screens/projects.jpg" alt="Projeler sayfası" width={1200} height={800} className="h-auto w-full" />
              </BrowserFrame>
              <figcaption className="mt-3 text-sm text-slate-500">Birden çok proje oluştur, her biri kendi notları ve üyeleriyle.</figcaption>
            </figure>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 className="text-center text-2xl font-bold tracking-tight">Üç adımda hazır</h2>
            <div className="mt-10 grid gap-6 sm:grid-cols-3">
              {STEPS.map((s) => (
                <div key={s.n} className="card p-6">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">{s.n}</span>
                  <h3 className="mt-4 font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">{s.body}</p>
                </div>
              ))}
            </div>
            <div className="mt-12 text-center">
              <Link href="/login?mode=signup" className="btn-primary px-6 py-2.5">Hemen başla</Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-slate-200 py-8 text-center text-xs text-slate-400">
        CADstream · FRC takımları için Onshape görüntüleyici. Onshape, PTC Inc.&apos;in markasıdır; CADstream bağımsız bir projedir.
      </footer>
    </div>
  );
}

function BrowserFrame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10 ${className}`}>
      <div className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
      </div>
      {children}
    </div>
  );
}
