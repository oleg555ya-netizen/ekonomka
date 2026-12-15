import { useState } from "react";
import { toast } from "sonner";
import { CATEGORY_ICONS, CATEGORY_TONES, categoryIconName, categoryName, customCategories } from "@/lib/ekonomka/categories";
import { useCart } from "@/lib/ekonomka/context";
import { useT } from "@/lib/ekonomka/i18n";
import { addCustomCategory } from "@/lib/ekonomka/mutate";
import { CORE_SPEND, MORE_SPEND, type SpendId, type Tone } from "@/lib/ekonomka/types";
import { CategoryMark } from "./category-mark";
import { chipOff, chipOn, toneClass } from "./ui";

export function CategoryPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { state, update } = useCart();
  const t = useT();
  const moreOpen = MORE_SPEND.includes(value as SpendId) || value.startsWith("c_");
  const [more, setMore] = useState(moreOpen);
  const [draft, setDraft] = useState(false);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string>("basket");
  const [tone, setTone] = useState<Tone>("teal");
  const custom = customCategories(state);

  function saveCustom() {
    const title = name.trim();
    if (!title) {
      toast(t("cat.needName"));
      return;
    }
    const id = `c_${Date.now().toString(36)}`;
    update((current) => addCustomCategory(current, { id, name: title, icon, tone }));
    onChange(id);
    setDraft(false);
    setName("");
    toast(t("cat.saved"));
  }

  function chip(id: string, label: string) {
    const on = value === id;
    return (
      <button key={id} type="button" className={`${on ? chipOn : chipOff} w-full items-center justify-start gap-2 px-3 text-left text-sm!`} onClick={() => onChange(id)}>
        <CategoryMark name={categoryIconName(id, custom)} />
        <span className="min-w-0 break-words">{label}</span>
      </button>
    );
  }

  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {CORE_SPEND.map((id) => chip(id, categoryName(state, id, t)))}
      </div>
      <button type="button" className={`${chipOff} w-full`} onClick={() => setMore((open) => !open)}>
        {more ? t("cat.less") : t("cat.more")}
      </button>
      {more ? (
        <div className="grid gap-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {MORE_SPEND.map((id) => chip(id, categoryName(state, id, t)))}
            {custom.map((item) => chip(item.id, item.name))}
          </div>
          {draft ? (
            <div className="grid gap-2 rounded-card bg-card p-3">
              <input className="h-11 rounded-full border border-line bg-paper px-3 font-bold" placeholder={t("cat.customName")} value={name} onChange={(event) => setName(event.target.value)} />
              <p className="text-sm font-bold">{t("cat.icon")}</p>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_ICONS.map((item) => (
                  <button key={item} type="button" aria-label={item} className={item === icon ? chipOn : chipOff} onClick={() => setIcon(item)}>
                    <CategoryMark name={item} />
                  </button>
                ))}
              </div>
              <p className="text-sm font-bold">{t("cat.tone")}</p>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_TONES.map((item) => (
                  <button key={item} type="button" aria-label={item} className={item === tone ? chipOn : chipOff} onClick={() => setTone(item)}>
                    <span className={`size-4 rounded-full ${toneClass(item)}`} />
                  </button>
                ))}
              </div>
              <button type="button" className={chipOn} onClick={saveCustom}>{t("common.save")}</button>
            </div>
          ) : (
            <button type="button" className={`${chipOff} w-full`} onClick={() => setDraft(true)}>{t("cat.custom")}</button>
          )}
        </div>
      ) : null}
    </div>
  );
}
