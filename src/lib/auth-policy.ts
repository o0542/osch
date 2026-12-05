import ipaddr from "ipaddr.js";

/** Exact addresses and CIDR ranges use one parser; invalid rules fail closed. */
export function ipAllowed(rules: string, address: string | undefined) {
  if (!rules.trim()) return true;
  if (!address || !ipaddr.isValid(address)) return false;
  try {
    const ip = ipaddr.process(address);
    return rules.split(/[\s,;]+/).filter(Boolean).some((rule) => {
      if (rule.includes("/")) {
        const [network, prefix] = ipaddr.parseCIDR(rule);
        return ip.kind() === network.kind() && ip.match(network, prefix);
      }
      const target = ipaddr.process(rule);
      return ip.kind() === target.kind() && ip.toNormalizedString() === target.toNormalizedString();
    });
  } catch {
    return false;
  }
}

export const PASSWORD_ROTATION_OPERATIONS = new Set([
  "admin:changeOwnPassword", "admin:recordLogin", "admin:getPortalOverview",
  "role-governance:getMyPortalProfile", "role-governance:getMyRoleAccess",
]);
export function passwordRotationAllows(required: boolean, operation: string | null | undefined) {
  return !required || (typeof operation === "string" && PASSWORD_ROTATION_OPERATIONS.has(operation));
}