import { createAdminClient } from "@/lib/supabase/admin";
import { config, supabasePorts, type SupabasePorts } from "@/lib/config";

export interface AllocatedPorts {
  appPort: number;
  supabaseBase: number;
  supabase: SupabasePorts;
}

/**
 * Atomically allocate an app port plus a full Supabase port block for a product
 * via the `allocate_ports` RPC (advisory-locked, reuses freed ports).
 */
export async function allocatePorts(
  productId: string,
): Promise<AllocatedPorts> {
  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("allocate_ports", {
    p_product_id: productId,
    p_app_base: config.ports.appBase,
    p_sb_start: config.ports.supabaseBlockStart,
    p_sb_size: config.ports.supabaseBlockSize,
    p_offsets: config.ports.supabaseOffsets,
  });
  if (error) throw error;

  const appPort = data.app_port as number;
  const supabaseBase = data.supabase_base as number;
  return { appPort, supabaseBase, supabase: supabasePorts(supabaseBase) };
}

/** Release every port held by a product (e.g. on teardown). */
export async function releasePorts(productId: string): Promise<void> {
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("port_allocations")
    .delete()
    .eq("product_id", productId);
  if (error) throw error;
}
