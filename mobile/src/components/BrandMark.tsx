import { Image, View } from "react-native";
import { christmasSeason } from "../lib/church-calendar";

// The Grace & Gather emblem: a small chapel at night with a lit door, inside
// a ring. Drawn in assets/brand/emblem.svg.
//
// It always sits on its own dark espresso disc, like a seal, so the gold and
// cream stay readable over a bright church picture as well as in the dark
// rooms. Small sizes use a bolder rendering of the same drawing, because its
// fine lines vanish when it is only a few millimetres wide.
//
// It sits beside the written name, so it is hidden from screen readers.
const ESPRESSO = "#1B1612";
const FINE = require("../../assets/brand/emblem.png");
const BOLD = require("../../assets/brand/emblem-small.png");
// From 1 December to 7 January the chapel wears snow, with a bright star and
// a sprig of holly (assets/brand/emblem-christmas.svg).
const CHRISTMAS_FINE = require("../../assets/brand/emblem-christmas.png");
const CHRISTMAS_BOLD = require("../../assets/brand/emblem-christmas-small.png");

export default function BrandMark({ size = 34 }: { size?: number }) {
  const christmas = christmasSeason(new Date());
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: ESPRESSO,
        boxShadow: "0px 2px 10px rgba(0,0,0,0.45)",
      }}
    >
      <Image
        source={
          christmas
            ? size < 64
              ? CHRISTMAS_BOLD
              : CHRISTMAS_FINE
            : size < 64
              ? BOLD
              : FINE
        }
        accessible={false}
        style={{ width: size, height: size }}
      />
    </View>
  );
}
