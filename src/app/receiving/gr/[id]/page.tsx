"use client";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { LoadingSkeleton } from "@/components/ui";
import { useGoodsReceiptById } from "@/hooks/useWMS";
import { formatDate, formatDateTime } from "@/lib/utils";
import { decodeId } from "@/lib/obfuscate";

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-[11px] font-semibold text-[var(--text2)] mb-2">{children}</div>;
}

function Row({ label, value, mono = false, highlight = false }: {
  label: string;
  value?: string | number | null;
  mono?: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="flex justify-between items-start gap-4 py-2.5 border-b border-[var(--border)] last:border-0">
      <span className="text-xs text-[var(--text3)] shrink-0">{label}</span>
      <span className={`text-xs text-right ${mono ? "font-mono" : ""} ${highlight ? "text-[var(--brand)] font-medium" : "text-[var(--text1)]"}`}>
        {value ?? "—"}
      </span>
    </div>
  );
}

export default function GoodsReceiptDetailPage() {
  const { id: encodedId } = useParams<{ id: string }>();
  const id     = decodeId(encodedId);
  const router = useRouter();

  const { data: gr, isLoading } = useGoodsReceiptById(id);

  if (isLoading) return <AppLayout><LoadingSkeleton rows={8} /></AppLayout>;
  if (!gr) return (
    <AppLayout>
      <div className="text-[var(--text3)] text-sm">GR record not found</div>
    </AppLayout>
  );

  return (
    <AppLayout>
      <div className="animate-in max-w-lg mx-auto space-y-4">

        {/* Header */}
        <div>
          <button
            onClick={() => router.push("/receiving?tab=gr")}
            className="btn btn-ghost text-xs mb-3 -ml-1 flex items-center gap-1">
            <ArrowLeft size={14} />Back
          </button>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-mono text-xl font-bold text-[var(--text1)]">{gr.material_doc ?? "—"}</h1>
              <div className="text-xs text-[var(--text3)] mt-0.5">Goods Receipt Dashboard</div>
              {(gr.plant || gr.sloc) && (
                <div className="text-xs text-[var(--text3)] mt-0.5 font-mono">
                  {gr.plant && gr.sloc ? `${gr.plant} / ${gr.sloc}` : (gr.plant ?? gr.sloc)}
                </div>
              )}
            </div>
            {gr.cleaned !== null && (
              <span className={`badge border text-xs shrink-0 mt-1 ${
                gr.cleaned
                  ? "bg-[var(--ok-bg)] text-[var(--ok)] border-[var(--ok-border)]"
                  : "bg-[var(--fail-bg)] text-[var(--fail)] border-[var(--fail-border)]"
              }`}>
                {gr.cleaned ? "รับแล้ว" : "ไม่ผ่าน"}
              </span>
            )}
          </div>
        </div>

        {/* Section 1: ข้อมูลการรับ */}
        <div>
          <SectionLabel>ข้อมูลการรับเข้า</SectionLabel>
          <div className="card px-4 py-1">
            <Row label="เลขที่การรับเข้า"       value={gr.material_doc}  mono />
            <Row label="วัน/เดือน/ปี"            value={gr.posting_date ? gr.posting_date.split("-").reverse().join("/") : null} />
            <Row label="เวลา"                    value={gr.posting_time?.slice(0, 5)} mono />
            <Row label="เลขที่ INV (Reference)"  value={gr.invoice_no}   mono />
          </div>
        </div>

        {/* Section 2: ข้อมูลสินค้า */}
        <div>
          <SectionLabel>ข้อมูลสินค้า</SectionLabel>
          <div className="card px-4 py-1">
            <Row label="ชื่อบริษัท"   value={gr.supplier_name} />
            <Row label="ชื่อยา"       value={gr.material_desc} />
            <Row label="รหัสยา"       value={gr.material_code} mono />
            <Row label="Lot / Batch"  value={gr.batch_no}      mono />
            <Row label="วันหมดอายุ"  value={formatDate(gr.shelf_life)} />
          </div>
        </div>

        {/* Section 3: รายละเอียดการรับ */}
        <div>
          <SectionLabel>รายละเอียดการรับเข้า</SectionLabel>
          <div className="card px-4 py-1">
            <Row label="จำนวน"               value={gr.qty_unit !== null ? `${gr.qty_unit} ${gr.base_unit ?? ""}`.trim() : null} mono />
            <Row label="อุณหภูมิ"             value={gr.temperature !== null ? `${gr.temperature} °C` : null} />
            <Row label="ความสะอาด"            value={gr.cleaned === null ? null : gr.cleaned ? "ผ่าน" : "ไม่ผ่าน"} />
            <Row label="เวลาที่รถมาถึง"       value={gr.received_time ? formatDateTime(gr.received_time) : null} />
            <Row label="ผู้ตรวจ / ผู้บันทึก" value={gr.created_by} />
          </div>
        </div>

      </div>
    </AppLayout>
  );
}
