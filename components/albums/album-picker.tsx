"use client";

import type { AlbumOption } from "@/features/albums/queries";

export type AlbumChoice = { album: string; newName: string }; // album: "none" | "new" | <uuid>

/** Escolher (ou criar) o álbum. Avisa quando o álbum é de um evento com convidados. */
export function AlbumPicker({ albums, value, onChange, noneLabel = "Sem álbum (só na linha do tempo)" }: {
  albums: AlbumOption[];
  value: AlbumChoice;
  onChange: (v: AlbumChoice) => void;
  noneLabel?: string;
}) {
  const chosen = albums.find((a) => a.id === value.album);
  return (
    <div className="space-y-2">
      <select
        value={value.album}
        onChange={(e) => onChange({ ...value, album: e.target.value })}
        className="h-12 w-full rounded-2xl border border-line bg-paper px-4 text-[15px]"
        aria-label="Álbum"
      >
        <option value="none">{noneLabel}</option>
        <option value="new">＋ Criar um álbum novo…</option>
        {albums.length > 0 && (
          <optgroup label="Álbuns e eventos">
            {albums.map((a) => (
              <option key={a.id} value={a.id}>
                {a.emoji} {a.name} · {a.count}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      {value.album === "new" && (
        <input
          autoFocus
          value={value.newName}
          onChange={(e) => onChange({ ...value, newName: e.target.value })}
          maxLength={80}
          placeholder="Ex.: Viagem para a praia 2021"
          className="h-12 w-full rounded-2xl border border-line bg-paper px-4 text-[15px]"
          aria-label="Nome do novo álbum"
        />
      )}
      {chosen?.guests && (
        <p className="text-sm text-[#7a5b26]">⚠ Esse é um evento com convidados: quem entrou pelo QR dele também vai ver estas memórias.</p>
      )}
    </div>
  );
}
