import React from "react";
import AccountScreen from "../../../components/AccountScreen";
import { useAuth } from "../../../state/AuthProvider";
export default function AccountRoute() {
  const { account } = useAuth();
  return <AccountScreen key={account?.id || "guest"} />;
}
