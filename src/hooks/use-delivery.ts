import * as React from "react"
import {
  DeliveryContext,
  type DeliveryContextValue,
} from "@/context/delivery-context"

export function useDelivery(): DeliveryContextValue {
  const context = React.useContext(DeliveryContext)
  if (!context) {
    throw new Error("useDelivery must be used within a DeliveryProvider")
  }
  return context
}
