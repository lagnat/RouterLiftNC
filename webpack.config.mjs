import CompressionPlugin from "compression-webpack-plugin";
import HtmlWebpackPlugin from "html-webpack-plugin";
import HtmlInlineScriptPlugin from "html-inline-script-webpack-plugin";
import { resolve } from "node:path";

const root = process.cwd();

export default {
  mode: "production",
  target: ["web", "es2020"],
  entry: resolve(root, "script.js"),
  devtool: "inline-source-map",
  output: {
    path: resolve(root, "dist"),
    filename: "app.js",
    clean: true,
  },
  module: {
    rules: [
      {
        test: /\.css$/i,
        use: ["style-loader", "css-loader"],
      },
      {
        test: /\.woff2$/i,
        type: "asset/inline",
      },
    ],
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: resolve(root, "index.html"),
      inject: "body",
    }),
    new HtmlInlineScriptPlugin(),
    new CompressionPlugin({
      algorithm: "gzip",
      filename: "[path][base].gz",
      test: /\.html$/i,
      deleteOriginalAssets: false,
    }),
  ],
};
