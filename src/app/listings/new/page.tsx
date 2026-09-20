"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Category, PriceUnit } from "@/types/database";

export default function NewListingPage() {
  const router = useRouter();
  const supabase = createClient();

  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<number | "">("");
  const [priceAmount, setPriceAmount] = useState("");
  const [priceUnit, setPriceUnit] = useState<PriceUnit>("day");
  const [depositAmount, setDepositAmount] = useState("0");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);
  const [files, setFiles] = useState<FileList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase
      .from("categories")
      .select("*")
      .order("id")
      .then(({ data }) => setCategories(data ?? []));
  }, [supabase]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setError("Please log in first.");
      return;
    }
    if (!categoryId) {
      setError("Choose a category.");
      return;
    }

    setLoading(true);

    const { data: listing, error: insertError } = await supabase
      .from("listings")
      .insert({
        owner_id: userData.user.id,
        title,
        description,
        category_id: categoryId,
        price_amount: parseFloat(priceAmount),
        price_unit: priceUnit,
        deposit_amount: parseFloat(depositAmount || "0"),
        city,
        area,
        delivery_available: deliveryAvailable,
      })
      .select()
      .single();

    if (insertError || !listing) {
      setError(insertError?.message ?? "Could not create listing.");
      setLoading(false);
      return;
    }

    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const path = `${listing.id}/${Date.now()}-${file.name}`;
        const { error: uploadError } = await supabase.storage
          .from("listing-photos")
          .upload(path, file);
        if (!uploadError) {
          const { data: pub } = supabase.storage.from("listing-photos").getPublicUrl(path);
          await supabase
            .from("listing_photos")
            .insert({ listing_id: listing.id, url: pub.publicUrl, sort_order: i });
        }
      }
    }

    router.push(`/listings/${listing.id}`);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold mb-6">List an item</h1>
      <form onSubmit={onSubmit} className="space-y-5">
        <div>
          <label className="text-sm font-medium mb-1 block">Title</label>
          <input
            className="input"
            required
            placeholder="e.g. Sony A7 IV Camera with 24-70mm lens"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div>
          <label className="text-sm font-medium mb-1 block">Description</label>
          <textarea
            className="input min-h-[120px]"
            required
            placeholder="Condition, what's included, pickup instructions…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div>
          <label className="text-sm font-medium mb-1 block">Category</label>
          <select
            className="input"
            required
            value={categoryId}
            onChange={(e) => setCategoryId(Number(e.target.value))}
          >
            <option value="">Select a category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-1 block">Price (₹)</label>
            <input
              type="number"
              min="0"
              step="1"
              className="input"
              required
              value={priceAmount}
              onChange={(e) => setPriceAmount(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Per</label>
            <select
              className="input"
              value={priceUnit}
              onChange={(e) => setPriceUnit(e.target.value as PriceUnit)}
            >
              <option value="hour">Hour</option>
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </div>
        </div>
        <div>
          <label className="text-sm font-medium mb-1 block">Security deposit (₹, optional)</label>
          <input
            type="number"
            min="0"
            step="1"
            className="input"
            value={depositAmount}
            onChange={(e) => setDepositAmount(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-1 block">City</label>
            <input className="input" required value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Area (optional)</label>
            <input className="input" value={area} onChange={(e) => setArea(e.target.value)} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={deliveryAvailable}
            onChange={(e) => setDeliveryAvailable(e.target.checked)}
          />
          I can deliver this item
        </label>
        <div>
          <label className="text-sm font-medium mb-1 block">Photos</label>
          <input
            type="file"
            accept="image/*"
            multiple
            className="input"
            onChange={(e) => setFiles(e.target.files)}
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" disabled={loading}>
          {loading ? "Publishing…" : "Publish listing"}
        </button>
      </form>
    </div>
  );
}
