import { useState, FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, ImagePlus, X } from "lucide-react";

const ANON_USER_ID = "00000000-0000-0000-0000-000000000000";

const CATEGORIES = [
  "Beverages", "Tech", "Fashion", "Beauty", "Food", "Fitness",
  "Travel", "Gaming", "Home", "Finance", "Other",
];

export default function PostJob() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const [brandName, setBrandName] = useState("");
  const [productName, setProductName] = useState("");
  const [description, setDescription] = useState("");
  const [videoTopic, setVideoTopic] = useState("");
  const [deliverables, setDeliverables] = useState("One (1) 60-90 second integrated mid-roll placement.");
  const [usageRights, setUsageRights] = useState("30 days of organic social media boosting.");
  const [callToAction, setCallToAction] = useState("Direct viewers to a custom link in the description and a pinned comment.");
  const [exclusivity, setExclusivity] = useState("No other competing brands for 7 days post-upload.");
  const [industryCategory, setIndustryCategory] = useState("");
  const [budget, setBudget] = useState("");

  const [productImage, setProductImage] = useState<File | null>(null);
  const [productImagePreview, setProductImagePreview] = useState<string | null>(null);
  const [additionalImages, setAdditionalImages] = useState<{ file: File; preview: string }[]>([]);

  const handleProductImage = (file: File) => {
    setProductImage(file);
    setProductImagePreview(URL.createObjectURL(file));
  };

  const addAdditionalImage = (file: File) => {
    if (additionalImages.length >= 4) return;
    setAdditionalImages(prev => [...prev, { file, preview: URL.createObjectURL(file) }]);
  };

  const removeAdditionalImage = (i: number) => {
    setAdditionalImages(prev => prev.filter((_, idx) => idx !== i));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!brandName || !productName || !description) {
      toast({ variant: "destructive", title: "Required fields missing" });
      return;
    }
    setSubmitting(true);

    let productImageUrl: string | null = null;
    if (productImage) {
      const path = `marketplace/${Date.now()}_${productImage.name}`;
      const { error } = await supabase.storage.from("products").upload(path, productImage);
      if (!error) {
        const { data } = supabase.storage.from("products").getPublicUrl(path);
        productImageUrl = data.publicUrl;
      }
    }

    const additionalUrls: string[] = [];
    for (const img of additionalImages) {
      const path = `marketplace/${Date.now()}_${img.file.name}`;
      const { error } = await supabase.storage.from("products").upload(path, img.file);
      if (!error) {
        const { data } = supabase.storage.from("products").getPublicUrl(path);
        additionalUrls.push(data.publicUrl);
      }
    }

    const { error } = await supabase.from("marketplace_jobs").insert({
      user_id: ANON_USER_ID,
      brand_name: brandName,
      product_name: productName,
      product_image_url: productImageUrl,
      additional_image_urls: additionalUrls,
      description,
      video_topic: videoTopic || null,
      deliverables: deliverables || null,
      usage_rights: usageRights || null,
      call_to_action: callToAction || null,
      exclusivity: exclusivity || null,
      industry_category: industryCategory || null,
      budget: budget || null,
    } as any);

    if (error) {
      toast({ variant: "destructive", title: "Error", description: error.message });
      setSubmitting(false);
      return;
    }

    toast({ title: "Job posted!", description: "Your product placement brief is now live." });
    navigate("/marketplace");
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <div className="container mx-auto max-w-3xl px-4 py-8">
        <Button variant="ghost" onClick={() => navigate("/marketplace")} className="mb-6 gap-2">
          <ArrowLeft className="h-4 w-4" /> Back to Marketplace
        </Button>

        <h1 className="mb-2 text-2xl font-bold">Post a Product Placement Job</h1>
        <p className="mb-8 text-muted-foreground">Fill in the creative brief for creators to browse and accept.</p>

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Brand details */}
          <Card>
            <CardHeader><CardTitle className="text-base">Brand Details</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Brand Name *</Label>
                <Input value={brandName} onChange={e => setBrandName(e.target.value)} placeholder="e.g. AquaPure" required />
              </div>
              <div className="space-y-2">
                <Label>Product Name *</Label>
                <Input value={productName} onChange={e => setProductName(e.target.value)} placeholder="e.g. AquaPure Water Bottle" required />
              </div>
              <div className="space-y-2">
                <Label>Industry Category</Label>
                <Select value={industryCategory} onValueChange={setIndustryCategory}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Budget</Label>
                <Input value={budget} onChange={e => setBudget(e.target.value)} placeholder="e.g. $500-$1,000" />
              </div>
            </CardContent>
          </Card>

          {/* Product images */}
          <Card>
            <CardHeader><CardTitle className="text-base">Product Images</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Main Product Image</Label>
                {!productImagePreview ? (
                  <label className="flex h-32 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border hover:border-primary/50">
                    <ImagePlus className="mb-1 h-6 w-6 text-muted-foreground/50" />
                    <span className="text-sm text-muted-foreground">Upload product image</span>
                    <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && handleProductImage(e.target.files[0])} />
                  </label>
                ) : (
                  <div className="relative inline-block">
                    <img src={productImagePreview} alt="Product" className="h-32 rounded-lg object-cover" />
                    <button type="button" onClick={() => { setProductImage(null); setProductImagePreview(null); }} className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label>Additional Reference Images</Label>
                <div className="grid grid-cols-4 gap-2">
                  {additionalImages.map((img, i) => (
                    <div key={i} className="group relative">
                      <img src={img.preview} alt="" className="aspect-square rounded-lg object-cover" />
                      <button type="button" onClick={() => removeAdditionalImage(i)} className="absolute right-1 top-1 rounded-full bg-destructive p-1 text-destructive-foreground opacity-0 group-hover:opacity-100">
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {additionalImages.length < 4 && (
                    <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border hover:border-primary/50">
                      <ImagePlus className="h-5 w-5 text-muted-foreground/50" />
                      <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && addAdditionalImage(e.target.files[0])} />
                    </label>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Creative brief */}
          <Card>
            <CardHeader><CardTitle className="text-base">Creative Brief</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Description / Brief *</Label>
                <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Describe the product placement objectives, key features to highlight..." rows={4} required />
              </div>
              <div className="space-y-2">
                <Label>Video Topic</Label>
                <Input value={videoTopic} onChange={e => setVideoTopic(e.target.value)} placeholder="What the video should be about" />
              </div>
              <div className="space-y-2">
                <Label>Deliverables</Label>
                <Input value={deliverables} onChange={e => setDeliverables(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Usage Rights</Label>
                <Input value={usageRights} onChange={e => setUsageRights(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Call to Action</Label>
                <Input value={callToAction} onChange={e => setCallToAction(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Exclusivity</Label>
                <Input value={exclusivity} onChange={e => setExclusivity(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" disabled={submitting} size="lg" className="gap-2">
              {submitting ? "Posting..." : "Post Job"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
