import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { X, ExternalLink } from "lucide-react";
import { SITE } from "../site";
import { useDialog } from "./ui";

const BookingContext = createContext<{ open: () => void; warm: () => void }>({ open: () => {}, warm: () => {} });
export const useBooking = () => useContext(BookingContext);

/**
 * Fenêtre de réservation, sans barre d'en-tête : le module occupe tout l'espace.
 *  - mobile : plein écran, bouton de fermeture flottant discret en haut à droite ;
 *  - tablette / ordinateur : panneau arrondi centré sur le site assombri, bouton de
 *    fermeture à l'extérieur du panneau (au-dessus sur tablette, à droite sur grand écran) :
 *    il ne masque jamais le module.
 * Fermeture aussi par Échap ou clic à côté du panneau.
 *
 * Rapidité : le module est préchargé en arrière-plan (quand le navigateur est libre,
 * ou dès que l'on approche un bouton « Réserver ») puis gardé en mémoire : il ne se
 * recharge pas à chaque ouverture.
 */
const BookingModal = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const ref = useDialog(isOpen, onClose);
  const [loaded, setLoaded] = useState(false);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="Prendre rendez-vous"
      aria-hidden={!isOpen}
      tabIndex={-1}
      // inert : tant que la fenêtre est fermée, rien n'y est cliquable ni atteignable au clavier
      inert={!isOpen}
      className={`fixed inset-0 z-[100] flex items-center justify-center md:px-6 md:pb-6 md:pt-20 xl:p-10 transition-[opacity,visibility] duration-300 ${
        isOpen ? "opacity-100 visible" : "opacity-0 invisible pointer-events-none"
      }`}
    >
      {/* Fond : le site reste visible, assombri (tablette / ordinateur) */}
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-deep-brown/60 backdrop-blur-sm" />

      <div
        className={`relative w-full h-[100dvh] md:h-full md:max-w-5xl md:rounded-3xl bg-white md:shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none ${
          isOpen ? "translate-y-0" : "translate-y-8"
        }`}
      >
        {/* Écran d'attente, visible tant que le module n'est pas chargé */}
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 text-center md:rounded-3xl bg-nude-50">
          <span
            aria-hidden="true"
            className="w-10 h-10 rounded-full border-2 border-sand border-t-deep-brown animate-spin motion-reduce:animate-none"
          />
          <p className="font-serif text-2xl text-deep-brown">Chargement de l'agenda…</p>
          <a
            href={SITE.bookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-xs uppercase tracking-widest font-bold text-deep-brown/70 hover:text-deep-brown underline-offset-4 hover:underline"
          >
            Ouvrir dans un nouvel onglet <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>

        <div className="absolute inset-0 overflow-hidden md:rounded-3xl">
          <iframe
            src={SITE.bookingUrl}
            onLoad={() => setLoaded(true)}
            className={`relative w-full h-full border-none bg-white transition-opacity duration-500 ${
              loaded ? "opacity-100" : "opacity-0"
            }`}
            title="Module de réservation en ligne des séances de kinésiologie"
          />
        </div>

        <button
          type="button"
          onClick={onClose}
          data-autofocus
          aria-label="Fermer la réservation"
          className="absolute z-10 flex items-center justify-center rounded-full bg-deep-brown/85 text-nude-50 backdrop-blur-md shadow-lg ring-1 ring-white/20 transition-transform hover:scale-105 active:scale-95
            w-10 h-10 top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))]
            md:w-12 md:h-12 md:-top-16 md:right-0 xl:top-0 xl:-right-16 md:bg-nude-50 md:text-deep-brown md:ring-0"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

export const BookingProvider = ({ children }: { children: ReactNode }) => {
  const [isOpen, setIsOpen] = useState(false);
  // Le module n'est monté qu'une fois « réchauffé » : rien n'est chargé au tout premier affichage du site.
  const [warmed, setWarmed] = useState(false);
  const warm = () => setWarmed(true);

  useEffect(() => {
    // Ne pas consommer de données si le visiteur a activé l'économie de données.
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;

    // Préchargement quand le navigateur est libre, quelques secondes après l'affichage du site.
    let idle: number | undefined;
    const timer = window.setTimeout(() => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
      if (ric) idle = ric(warm);
      else warm();
    }, 2500);

    // Préchargement immédiat dès que l'on survole / touche / atteint au clavier un bouton de réservation.
    const onIntent = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.("[data-booking]")) warm();
    };
    for (const t of ["pointerover", "touchstart", "focusin"]) document.addEventListener(t, onIntent, { passive: true });

    return () => {
      window.clearTimeout(timer);
      if (idle !== undefined) (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(idle);
      for (const t of ["pointerover", "touchstart", "focusin"]) document.removeEventListener(t, onIntent);
    };
  }, []);

  const open = () => {
    setWarmed(true);
    setIsOpen(true);
  };

  return (
    <BookingContext.Provider value={{ open, warm }}>
      {children}
      {warmed && <BookingModal isOpen={isOpen} onClose={() => setIsOpen(false)} />}
    </BookingContext.Provider>
  );
};
