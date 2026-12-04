"use client";

import { ToastContainer } from "react-toastify";
import { useTheme } from "@/lib/theme";

export default function ToastProvider() {
  const { isNight } = useTheme();

  return (
    <ToastContainer
      position="top-right"
      autoClose={2600}
      limit={2}
      hideProgressBar={false}
      newestOnTop
      closeOnClick
      pauseOnFocusLoss
      pauseOnHover
      theme={isNight ? "dark" : "light"}
    />
  );
}
