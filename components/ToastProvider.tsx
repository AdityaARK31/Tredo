"use client";

import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

export default function ToastProvider() {
  return (
    <ToastContainer
      position="top-right"
      autoClose={2500}
      hideProgressBar
      closeButton={false}
      toastStyle={{
        backgroundColor: "#ffffff",
        color: "#171717",
        border: "1px solid #171717",
        borderLeft: "4px solid #171717",
        borderRadius: "0px",
        fontSize: "14px",
      }}
    />
  );
}
