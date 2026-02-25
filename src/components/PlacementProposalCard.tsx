import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Check, Clock } from "lucide-react";

interface PlacementProposalCardProps {
  timestampStart: string;
  timestampEnd: string;
  confidence: number;
  reasoning: string;
  selected: boolean;
  onSelect: () => void;
}

export function PlacementProposalCard({
  timestampStart,
  timestampEnd,
  confidence,
  reasoning,
  selected,
  onSelect,
}: PlacementProposalCardProps) {
  const confidenceColor =
    confidence > 70
      ? "bg-green-500"
      : confidence > 40
      ? "bg-yellow-500"
      : "bg-red-500";

  const confidenceLabel =
    confidence > 70 ? "High" : confidence > 40 ? "Medium" : "Low";

  return (
    <Card
      className={`transition-all cursor-pointer hover:shadow-md ${
        selected
          ? "border-primary ring-2 ring-primary/20"
          : "hover:border-primary/50"
      }`}
      onClick={onSelect}
    >
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <Badge variant="secondary" className="gap-1.5 font-mono text-xs">
            <Clock className="h-3 w-3" />
            {timestampStart} – {timestampEnd}
          </Badge>
          {selected && (
            <Badge className="gap-1 bg-primary text-primary-foreground">
              <Check className="h-3 w-3" /> Selected
            </Badge>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Confidence</span>
            <span className="font-medium">{confidenceLabel} ({confidence}%)</span>
          </div>
          <div className="relative h-2 rounded-full bg-muted overflow-hidden">
            <div
              className={`absolute inset-y-0 left-0 rounded-full transition-all ${confidenceColor}`}
              style={{ width: `${confidence}%` }}
            />
          </div>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">
          {reasoning}
        </p>

        <Button
          size="sm"
          variant={selected ? "default" : "outline"}
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          className="w-full gap-1.5"
        >
          {selected ? (
            <>
              <Check className="h-3.5 w-3.5" /> Selected
            </>
          ) : (
            "Select Clip"
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
