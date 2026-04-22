"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import * as api from "@/lib/api";
import type {
  CreateLocationPayload,
  CreateMovementPayload,
  CreateGoodsReceiptPayload,
  CreateGoodsReceiptInputPayload,
  AssignRulePayload,
  CreateCustomRulePayload,
} from "@/types";

export const QK = {
  plants:         ["plants"] as const,
  locations:      ["locations"] as const,
  location:       (c: string) => ["locations", c] as const,
  locationTypes:  ["locationTypes"] as const,
  locationZones:  ["locationZones"] as const,
  balance:        (c?: string) => c ? ["balance", c] : ["balance"],
  allBalance:     ["balance", "all"] as const,
  movements:      ["movements"] as const,
  locationMoves:  (c: string) => ["movements", c] as const,
  goodsReceipts:  ["goodsReceipts"] as const,
  pos:            ["pos"] as const,
  rules:          ["rules"] as const,
  locationRules:  (c: string) => ["locationRules", c] as const,
  valLogs:        (c?: string) => c ? ["valLogs", c] : ["valLogs"],
};

// Plants
export function usePlants() {
  return useQuery({ queryKey: QK.plants, queryFn: api.getDistinctPlants });
}
export function usePlantsFromLocations() {
  return useQuery({ queryKey: ["plantsFromLocations"], queryFn: api.getPlantsFromMasterLocation, staleTime: 60_000 });
}

// Locations
export function useLocations() {
  return useQuery({ queryKey: QK.locations, queryFn: api.getLocations });
}
export function useLocation(code: string) {
  return useQuery({ queryKey: QK.location(code), queryFn: () => api.getLocation(code), enabled: !!code });
}
export function useLocationTypes() {
  return useQuery({ queryKey: QK.locationTypes, queryFn: api.getLocationTypes });
}
export function useLocationZones() {
  return useQuery({ queryKey: QK.locationZones, queryFn: api.getLocationZones });
}
export function useMaterialCodeList() {
  return useQuery({ queryKey: ["materialCodes"], queryFn: api.getMaterialCodeList, staleTime: Infinity });
}
export function useFdaCategoryList() {
  return useQuery({ queryKey: ["fdaCategories"], queryFn: api.getFdaCategoryList, staleTime: Infinity });
}
export function useLocationTypeCodes() {
  return useQuery({ queryKey: ["locationTypeCodes"], queryFn: api.getLocationTypeCodes, staleTime: Infinity });
}

export function useDistinctBrands()            { return useQuery({ queryKey: ["distinctBrands"],            queryFn: api.getDistinctBrands,             staleTime: Infinity }); }
export function useDistinctBrandCodes()        { return useQuery({ queryKey: ["distinctBrandCodes"],        queryFn: api.getDistinctBrandCodes,         staleTime: Infinity }); }
export function useDistinctMaterialGroups()    { return useQuery({ queryKey: ["distinctMaterialGroups"],    queryFn: api.getDistinctMaterialGroups,     staleTime: Infinity }); }
export function useDistinctMaterialGroupDescs(){ return useQuery({ queryKey: ["distinctMaterialGroupDescs"],queryFn: api.getDistinctMaterialGroupDescs, staleTime: Infinity }); }
export function useDistinctMaterialGatherPacks(){ return useQuery({ queryKey: ["distinctMaterialGatherPacks"],queryFn: api.getDistinctMaterialGatherPacks, staleTime: Infinity }); }
export function useDistinctBaseUnits()         { return useQuery({ queryKey: ["distinctBaseUnits"],         queryFn: api.getDistinctBaseUnits,          staleTime: Infinity }); }
export function useDistinctSalesUnits()        { return useQuery({ queryKey: ["distinctSalesUnits"],        queryFn: api.getDistinctSalesUnits,         staleTime: Infinity }); }
export function useDistinctCombineBrands()     { return useQuery({ queryKey: ["distinctCombineBrands"],     queryFn: api.getDistinctCombineBrands,      staleTime: Infinity }); }
export function useDistinctDrugTypes()         { return useQuery({ queryKey: ["distinctDrugTypes"],         queryFn: api.getDistinctDrugTypes,          staleTime: Infinity }); }
export function useCreateLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: CreateLocationPayload) => api.createLocation(p),
    onSuccess: ({ error }) => {
      if (error) { toast.error(error); return; }
      toast.success("Location created");
      qc.invalidateQueries({ queryKey: QK.locations });
    },
  });
}
export function useUpdateLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ code, payload }: { code: string; payload: Parameters<typeof api.updateLocation>[1] }) =>
      api.updateLocation(code, payload),
    onSuccess: ({ error }, { code }) => {
      if (error) { toast.error(error); return; }
      toast.success("Location updated");
      qc.invalidateQueries({ queryKey: QK.locations });
      qc.invalidateQueries({ queryKey: QK.location(code) });
    },
  });
}

// Balance
export function useBalanceByLocation(locationCode: string) {
  return useQuery({
    queryKey: QK.balance(locationCode),
    queryFn:  () => api.getBalanceByLocation(locationCode),
    enabled:  !!locationCode,
  });
}
export function useAllBalance() {
  return useQuery({ queryKey: QK.allBalance, queryFn: api.getAllBalance });
}

// Movements
export function useMovement(id: string) {
  return useQuery({
    queryKey: ["movement", id],
    queryFn:  () => api.getMovement(id),
    enabled:  !!id,
  });
}
export function useMovementLogs(movementId: string) {
  return useQuery({
    queryKey: ["movementLogs", movementId],
    queryFn:  () => api.getValidationLogsByMovement(movementId),
    enabled:  !!movementId,
  });
}
export function useMovementsByMaterial(materialCode: string, batchNo?: string | null) {
  return useQuery({
    queryKey: ["movementsByMaterial", materialCode, batchNo ?? ""],
    queryFn:  () => api.getMovementsByMaterial(materialCode, batchNo),
    enabled:  !!materialCode,
  });
}
export function useMovements() {
  return useQuery({ queryKey: QK.movements, queryFn: () => api.getMovements(200) });
}
export function useLocationMovements(code: string) {
  return useQuery({
    queryKey: QK.locationMoves(code),
    queryFn:  () => api.getMovementsByLocation(code),
    enabled:  !!code,
  });
}
export function useCreateMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: CreateMovementPayload) => api.createMovement(p),
    onSuccess: ({ data, error }) => {
      if (error) { toast.error(error); return; }
      if (data?.status === false) {
        toast("Movement saved with issues", { icon: "⚠️" });
      } else {
        toast.success("Movement saved");
      }
      qc.invalidateQueries({ queryKey: ["movements"] });
      qc.invalidateQueries({ queryKey: ["balance"] });
      qc.invalidateQueries({ queryKey: QK.locations });
    },
  });
}

// Goods Receipt
export function useGoodsReceiptById(id: string) {
  return useQuery({
    queryKey: ["goodsReceipt", id],
    queryFn:  () => api.getGoodsReceiptById(id),
    enabled:  !!id,
  });
}
export function useGoodsReceiptsByMaterial(materialCode: string, batchNo?: string | null) {
  return useQuery({
    queryKey: ["goodsReceiptsByMaterial", materialCode, batchNo ?? ""],
    queryFn:  () => api.getGoodsReceiptsByMaterial(materialCode, batchNo),
    enabled:  !!materialCode,
  });
}
export function useGoodsReceipts() {
  return useQuery({ queryKey: QK.goodsReceipts, queryFn: () => api.getGoodsReceipts() });
}
export function useCreateGoodsReceipt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: CreateGoodsReceiptPayload) => api.createGoodsReceipt(p),
    onSuccess: ({ error }) => {
      if (error) { toast.error(error); return; }
      toast.success("GR recorded");
      qc.invalidateQueries({ queryKey: QK.goodsReceipts });
    },
  });
}

// PO
export function usePOsByPoNo(poNo: string) {
  return useQuery({
    queryKey: ["po", poNo],
    queryFn:  () => api.getPOsByPoNo(poNo),
    enabled:  !!poNo,
  });
}
export function usePOsByMaterial(materialCode: string, batchNo?: string | null) {
  return useQuery({
    queryKey: ["posByMaterial", materialCode, batchNo ?? ""],
    queryFn:  () => api.getPOsByMaterial(materialCode, batchNo),
    enabled:  !!materialCode,
  });
}
export function useInventoryPOs() {
  return useQuery({ queryKey: QK.pos, queryFn: () => api.getInventoryPOs() });
}

// Function-12: Receiving Check
export function useReceivingCheck(poNo: string) {
  return useQuery({
    queryKey: ["receivingCheck", poNo],
    queryFn:  () => api.getReceivingCheck(poNo),
    enabled:  !!poNo,
  });
}

// Validation Rules
export function useValidationRules() {
  return useQuery({ queryKey: QK.rules, queryFn: api.getValidationRules, staleTime: Infinity });
}
export function useAllValidationRules() {
  return useQuery({ queryKey: [...QK.rules, "all"], queryFn: api.getAllValidationRules });
}
export function useCreateCustomRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: CreateCustomRulePayload) => api.createCustomRule(p),
    onSuccess: ({ error }) => {
      if (error) { toast.error(error); return; }
      toast.success("Rule created");
      qc.invalidateQueries({ queryKey: QK.rules });
    },
  });
}
export function useToggleValidationRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ruleCode, isActive }: { ruleCode: string; isActive: boolean }) =>
      api.toggleValidationRule(ruleCode, isActive),
    onSuccess: ({ error }) => {
      if (error) { toast.error(error); return; }
      toast.success("Rule updated");
      qc.invalidateQueries({ queryKey: QK.rules });
    },
  });
}
export function useDeleteCustomRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ruleCode: string) => api.deleteCustomRule(ruleCode),
    onSuccess: ({ error }) => {
      if (error) { toast.error(error); return; }
      toast.success("Rule deleted");
      qc.invalidateQueries({ queryKey: QK.rules });
    },
  });
}
export function useUpdateCustomRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { ruleCode: string; rule_name: string; description?: string; root: import("@/types").ConditionGroup }) =>
      api.updateCustomRule(p.ruleCode, { rule_name: p.rule_name, description: p.description, root: p.root }),
    onSuccess: ({ error }) => {
      if (error) { toast.error(error); return; }
      toast.success("Rule updated");
      qc.invalidateQueries({ queryKey: QK.rules });
    },
  });
}

export function useCreateAndAssignConditionRule(locationCode: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: CreateCustomRulePayload & {
      severity?: "BLOCK" | "WARN";
      apply_on?: "PUT" | "PICK" | "ALL";
      priority?: number;
    }) => api.createAndAssignConditionRule(locationCode, p),
    onSuccess: ({ error }) => {
      if (error) { toast.error(error); return; }
      toast.success("Condition rule added");
      qc.invalidateQueries({ queryKey: QK.locationRules(locationCode) });
      qc.invalidateQueries({ queryKey: QK.rules });
    },
  });
}
export function useLocationRules(locationCode: string) {
  return useQuery({
    queryKey: QK.locationRules(locationCode),
    queryFn:  () => api.getLocationRules(locationCode),
    enabled:  !!locationCode,
  });
}
export function useAssignRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: AssignRulePayload) => api.assignRule(p),
    onSuccess: ({ error }, vars) => {
      if (error) { toast.error(error); return; }
      toast.success("Rule assigned");
      qc.invalidateQueries({ queryKey: QK.locationRules(vars.location_code) });
    },
  });
}
export function useRemoveRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ locationCode, ruleCode }: { locationCode: string; ruleCode: string }) =>
      api.removeRule(locationCode, ruleCode),
    onSuccess: (_, vars) => {
      toast.success("Rule removed");
      qc.invalidateQueries({ queryKey: QK.locationRules(vars.locationCode) });
    },
  });
}
export function useValidationLogs(locationCode?: string) {
  return useQuery({
    queryKey: QK.valLogs(locationCode),
    queryFn:  () => api.getValidationLogs(locationCode),
  });
}

// Mobile Dashboard
export function useMobileDashboard() {
  return useQuery({
    queryKey: ["mobileDashboard"],
    queryFn:  api.getMobileDashboard,
  });
}

// Goods Receipt Input
export function useGoodsReceiptInputs() {
  return useQuery({ queryKey: ["goodsReceiptInputs"], queryFn: () => api.getGoodsReceiptInputs() });
}
export function useCreateGoodsReceiptInput() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: CreateGoodsReceiptInputPayload) => api.createGoodsReceiptInput(p),
    onSuccess: ({ error }) => {
      if (error) { toast.error(error); return; }
      toast.success("บันทึก Goods Receipt เรียบร้อย");
      qc.invalidateQueries({ queryKey: ["goodsReceiptInputs"] });
    },
  });
}

// ─── Drug Zone Policy ─────────────────────────────────────

export function useDrugZonePolicies() {
  return useQuery({ queryKey: ["drugZones"], queryFn: api.getDrugZonePolicies });
}

export function useAddDrugZonePolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: Omit<api.DrugZonePolicy, "id" | "is_active">) => api.upsertDrugZonePolicy(p),
    onSuccess: ({ error }) => {
      if (error) { toast.error(error); return; }
      toast.success("เพิ่ม Zone Policy แล้ว");
      qc.invalidateQueries({ queryKey: ["drugZones"] });
    },
  });
}

export function useRemoveDrugZonePolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.removeDrugZonePolicy(id),
    onSuccess: () => {
      toast.success("ลบ Zone Policy แล้ว");
      qc.invalidateQueries({ queryKey: ["drugZones"] });
    },
  });
}

