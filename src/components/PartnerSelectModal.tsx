import { useEffect, useState } from 'react';
import { Check, UserCheck } from 'lucide-react';

interface PartnerSelectModalProps {
  isOpen: boolean;
  companyName: string;
  logoUrl: string;
  teamMembers: [string, string];
  initialSelected: string;
  onConfirm: (partner: string) => void;
}

export function PartnerSelectModal({
  isOpen,
  companyName,
  logoUrl,
  teamMembers,
  initialSelected,
  onConfirm,
}: PartnerSelectModalProps) {
  const [selected, setSelected] = useState<string>(
    teamMembers.includes(initialSelected) ? initialSelected : teamMembers[0]
  );
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelected(teamMembers.includes(initialSelected) ? initialSelected : teamMembers[0]);
      setImgFailed(false);
    }
  }, [initialSelected, isOpen, teamMembers]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(selected);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="partner-select-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 dark:bg-black/85 backdrop-blur-sm p-4"
    >
      <div className="bg-white dark:bg-[#111114] border border-slate-200 dark:border-zinc-800 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden transition-colors duration-200">
        {/* Brand Header */}
        <div className="px-6 pt-6 pb-4 border-b border-slate-200 dark:border-zinc-800 flex flex-col items-center text-center gap-3">
          <div className="h-11 px-3 py-1.5 rounded-lg bg-zinc-950 dark:bg-black border border-slate-800 dark:border-zinc-800 flex items-center justify-center">
            {logoUrl && !imgFailed ? (
              <img
                src={logoUrl}
                alt={`Logo ${companyName || 'Bora CRM'}`}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-8 w-auto max-w-[140px] object-contain"
              />
            ) : (
              <span className="font-display font-extrabold text-base tracking-tight text-white">
                bora<span className="text-[#F97316]">&gt;&gt;</span>
              </span>
            )}
          </div>

          <div>
            <h2
              id="partner-select-title"
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50"
            >
              Quem vai manipular o CRM?
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
              Escolha o sócio responsável pelos registros e movimentações desta sessão. Essa preferência será salva automaticamente.
            </p>
          </div>
        </div>

        {/* Partner Choice Form */}
        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5">
          <div role="radiogroup" aria-label="Escolha do sócio" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {teamMembers.map((member) => {
              const isSelected = selected === member;
              const initial = member.trim().charAt(0).toUpperCase() || 'S';
              return (
                <button
                  key={member}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelected(member)}
                  className={`group relative rounded-xl border p-4 text-left transition-all duration-150 cursor-pointer flex items-center gap-3 ${
                    isSelected
                      ? 'border-[#F97316] bg-orange-50 dark:bg-orange-500/10 shadow-xs'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-zinc-700 dark:hover:bg-zinc-900'
                  }`}
                >
                  <div
                    className={`h-10 w-10 rounded-lg flex items-center justify-center font-display font-bold text-base shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[#F97316] text-white'
                        : 'bg-white text-slate-700 border border-slate-200 dark:bg-[#09090B] dark:text-zinc-300 dark:border-zinc-800'
                    }`}
                  >
                    {initial}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="font-display font-semibold text-sm text-slate-900 dark:text-zinc-50 truncate">
                      {member}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                      Sócio(a) · {companyName || 'Bora CRM'}
                    </div>
                  </div>

                  <div
                    aria-hidden="true"
                    className={`h-5 w-5 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                      isSelected
                        ? 'border-[#F97316] bg-[#F97316] text-white'
                        : 'border-slate-300 bg-white dark:border-zinc-700 dark:bg-[#09090B]'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <UserCheck className="h-4 w-4" />
            <span>Continuar como {selected}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
