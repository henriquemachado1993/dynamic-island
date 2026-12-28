//! Every measure he may have to say, by how it is written. Two together, as "km/l" or "g/cm³", are made from these.

/// `written` are the ways of writing it. In each language, one and many of them; empty where it is not read as a measure.
pub struct Measure { pub written: &'static [&'static str], pub portuguese: (&'static str, &'static str), pub english: (&'static str, &'static str) }
const fn measure(written: &'static [&'static str], portuguese: (&'static str, &'static str), english: (&'static str, &'static str)) -> Measure { Measure { written, portuguese, english } }

pub const MEASURES: &[Measure] = &[
    // Weight
    measure(&["t"], ("tonelada", "toneladas"), ("metric ton", "metric tons")),
    measure(&["kg", "Kg", "KG", "kgs"], ("quilo", "quilos"), ("kilogram", "kilograms")),
    measure(&["g"], ("grama", "gramas"), ("gram", "grams")),
    measure(&["mg"], ("miligrama", "miligramas"), ("milligram", "milligrams")),
    measure(&["µg", "μg", "mcg"], ("micrograma", "microgramas"), ("microgram", "micrograms")),
    measure(&["lb", "lbs"], ("libra", "libras"), ("pound", "pounds")),
    measure(&["oz"], ("onça", "onças"), ("ounce", "ounces")),
    // Distance
    measure(&["km", "Km", "KM"], ("quilômetro", "quilômetros"), ("kilometer", "kilometers")),
    measure(&["m"], ("metro", "metros"), ("meter", "meters")),
    measure(&["hm"], ("hectômetro", "hectômetros"), ("hectometer", "hectometers")),
    measure(&["dam"], ("decâmetro", "decâmetros"), ("decameter", "decameters")),
    measure(&["dm"], ("decímetro", "decímetros"), ("decimeter", "decimeters")),
    measure(&["cm"], ("centímetro", "centímetros"), ("centimeter", "centimeters")),
    measure(&["mm"], ("milímetro", "milímetros"), ("millimeter", "millimeters")),
    measure(&["µm", "μm"], ("micrômetro", "micrômetros"), ("micrometer", "micrometers")),
    measure(&["nm"], ("nanômetro", "nanômetros"), ("nanometer", "nanometers")),
    // In Portuguese, "5 mi" are millions.
    measure(&["mi"], ("", ""), ("mile", "miles")),
    measure(&["ft"], ("pé", "pés"), ("foot", "feet")),
    measure(&["yd"], ("jarda", "jardas"), ("yard", "yards")),
    measure(&["pol"], ("polegada", "polegadas"), ("", "")),
    measure(&["nmi"], ("milha náutica", "milhas náuticas"), ("nautical mile", "nautical miles")),
    // Area
    measure(&["km²", "km2"], ("quilômetro quadrado", "quilômetros quadrados"), ("square kilometer", "square kilometers")),
    measure(&["m²", "m2"], ("metro quadrado", "metros quadrados"), ("square meter", "square meters")),
    measure(&["cm²", "cm2"], ("centímetro quadrado", "centímetros quadrados"), ("square centimeter", "square centimeters")),
    measure(&["mm²", "mm2"], ("milímetro quadrado", "milímetros quadrados"), ("square millimeter", "square millimeters")),
    measure(&["ha"], ("hectare", "hectares"), ("hectare", "hectares")),
    measure(&["ft²", "ft2", "sq ft"], ("pé quadrado", "pés quadrados"), ("square foot", "square feet")),
    measure(&["in²", "sq in"], ("polegada quadrada", "polegadas quadradas"), ("square inch", "square inches")),
    measure(&["yd²"], ("jarda quadrada", "jardas quadradas"), ("square yard", "square yards")),
    measure(&["mi²", "sq mi"], ("milha quadrada", "milhas quadradas"), ("square mile", "square miles")),
    measure(&["ac"], ("acre", "acres"), ("acre", "acres")),
    // Volume
    measure(&["km³", "km3"], ("quilômetro cúbico", "quilômetros cúbicos"), ("cubic kilometer", "cubic kilometers")),
    measure(&["m³", "m3"], ("metro cúbico", "metros cúbicos"), ("cubic meter", "cubic meters")),
    measure(&["cm³", "cm3"], ("centímetro cúbico", "centímetros cúbicos"), ("cubic centimeter", "cubic centimeters")),
    measure(&["mm³", "mm3"], ("milímetro cúbico", "milímetros cúbicos"), ("cubic millimeter", "cubic millimeters")),
    measure(&["L", "l"], ("litro", "litros"), ("liter", "liters")),
    measure(&["dL", "dl"], ("decilitro", "decilitros"), ("deciliter", "deciliters")),
    measure(&["cL", "cl"], ("centilitro", "centilitros"), ("centiliter", "centiliters")),
    measure(&["mL", "ml"], ("mililitro", "mililitros"), ("milliliter", "milliliters")),
    measure(&["gal"], ("galão", "galões"), ("gallon", "gallons")),
    measure(&["fl oz"], ("onça líquida", "onças líquidas"), ("fluid ounce", "fluid ounces")),
    measure(&["hL", "hl"], ("hectolitro", "hectolitros"), ("hectoliter", "hectoliters")),
    measure(&["ft³", "ft3", "cu ft"], ("pé cúbico", "pés cúbicos"), ("cubic foot", "cubic feet")),
    measure(&["in³", "cu in"], ("polegada cúbica", "polegadas cúbicas"), ("cubic inch", "cubic inches")),
    measure(&["tsp"], ("colher de chá", "colheres de chá"), ("teaspoon", "teaspoons")),
    measure(&["tbsp"], ("colher de sopa", "colheres de sopa"), ("tablespoon", "tablespoons")),
    measure(&["qt"], ("", ""), ("quart", "quarts")),
    // Time
    measure(&["h", "hr", "hrs"], ("hora", "horas"), ("hour", "hours")),
    measure(&["min", "mins"], ("minuto", "minutos"), ("minute", "minutes")),
    measure(&["s", "seg", "sec", "secs"], ("segundo", "segundos"), ("second", "seconds")),
    measure(&["ms"], ("milissegundo", "milissegundos"), ("millisecond", "milliseconds")),
    measure(&["µs", "μs"], ("microssegundo", "microssegundos"), ("microsecond", "microseconds")),
    measure(&["ns"], ("nanossegundo", "nanossegundos"), ("nanosecond", "nanoseconds")),
    // Speed, besides those made of two
    measure(&["mph"], ("milha por hora", "milhas por hora"), ("mile per hour", "miles per hour")),
    measure(&["kph", "kmh"], ("quilômetro por hora", "quilômetros por hora"), ("kilometer per hour", "kilometers per hour")),
    measure(&["kn", "kt"], ("nó", "nós"), ("knot", "knots")),
    measure(&["rpm", "RPM"], ("rotação por minuto", "rotações por minuto"), ("revolution per minute", "revolutions per minute")),
    measure(&["bpm", "BPM"], ("batida por minuto", "batidas por minuto"), ("beat per minute", "beats per minute")),
    measure(&["mpg"], ("milha por galão", "milhas por galão"), ("mile per gallon", "miles per gallon")),
    // Temperature and angle. In the weather nobody says Celsius.
    measure(&["°", "°C", "° C", "ºC", "º C"], ("grau", "graus"), ("degree", "degrees")),
    measure(&["°F", "° F", "ºF", "º F"], ("grau Fahrenheit", "graus Fahrenheit"), ("degree Fahrenheit", "degrees Fahrenheit")),
    measure(&["%"], ("por cento", "por cento"), ("percent", "percent")),
    measure(&["‰"], ("por mil", "por mil"), ("per thousand", "per thousand")),
    // Energy, power and electricity
    measure(&["J"], ("joule", "joules"), ("joule", "joules")),
    measure(&["kJ"], ("quilojoule", "quilojoules"), ("kilojoule", "kilojoules")),
    measure(&["cal"], ("caloria", "calorias"), ("calorie", "calories")),
    measure(&["kcal"], ("quilocaloria", "quilocalorias"), ("kilocalorie", "kilocalories")),
    measure(&["W"], ("watt", "watts"), ("watt", "watts")),
    measure(&["mW"], ("miliwatt", "miliwatts"), ("milliwatt", "milliwatts")),
    measure(&["kW"], ("quilowatt", "quilowatts"), ("kilowatt", "kilowatts")),
    measure(&["MW"], ("megawatt", "megawatts"), ("megawatt", "megawatts")),
    measure(&["GW"], ("gigawatt", "gigawatts"), ("gigawatt", "gigawatts")),
    measure(&["TW"], ("terawatt", "terawatts"), ("terawatt", "terawatts")),
    measure(&["Wh"], ("watt-hora", "watts-hora"), ("watt-hour", "watt-hours")),
    measure(&["kWh", "KWh"], ("quilowatt-hora", "quilowatts-hora"), ("kilowatt-hour", "kilowatt-hours")),
    measure(&["MWh"], ("megawatt-hora", "megawatts-hora"), ("megawatt-hour", "megawatt-hours")),
    measure(&["GWh"], ("gigawatt-hora", "gigawatts-hora"), ("gigawatt-hour", "gigawatt-hours")),
    measure(&["TWh"], ("terawatt-hora", "terawatts-hora"), ("terawatt-hour", "terawatt-hours")),
    measure(&["BTU", "BTUs"], ("bê tê u", "bê tê us"), ("BTU", "BTUs")),
    measure(&["hp", "HP"], ("cavalo de força", "cavalos de força"), ("horsepower", "horsepower")),
    measure(&["cv"], ("cavalo", "cavalos"), ("", "")),
    measure(&["V"], ("volt", "volts"), ("volt", "volts")),
    measure(&["mV"], ("milivolt", "milivolts"), ("millivolt", "millivolts")),
    measure(&["kV"], ("quilovolt", "quilovolts"), ("kilovolt", "kilovolts")),
    measure(&["A"], ("ampere", "amperes"), ("amp", "amps")),
    measure(&["mA"], ("miliampere", "miliamperes"), ("milliamp", "milliamps")),
    measure(&["Ah"], ("ampere-hora", "amperes-hora"), ("amp-hour", "amp-hours")),
    measure(&["mAh"], ("miliampere-hora", "miliamperes-hora"), ("milliamp-hour", "milliamp-hours")),
    measure(&["kVA"], ("quilovolt-ampere", "quilovolts-ampere"), ("kilovolt-amp", "kilovolt-amps")),
    measure(&["Ω"], ("ohm", "ohms"), ("ohm", "ohms")),
    measure(&["kΩ"], ("quilo-ohm", "quilo-ohms"), ("kilohm", "kilohms")),
    // Force and pressure
    measure(&["N"], ("newton", "newtons"), ("newton", "newtons")),
    measure(&["kN"], ("quilonewton", "quilonewtons"), ("kilonewton", "kilonewtons")),
    measure(&["Nm", "N·m"], ("newton-metro", "newtons-metro"), ("newton-meter", "newton-meters")),
    measure(&["kgf"], ("quilograma-força", "quilogramas-força"), ("kilogram-force", "kilograms-force")),
    measure(&["Pa"], ("pascal", "pascais"), ("pascal", "pascals")),
    measure(&["hPa"], ("hectopascal", "hectopascais"), ("hectopascal", "hectopascals")),
    measure(&["kPa"], ("quilopascal", "quilopascais"), ("kilopascal", "kilopascals")),
    measure(&["MPa"], ("megapascal", "megapascais"), ("megapascal", "megapascals")),
    measure(&["GPa"], ("gigapascal", "gigapascais"), ("gigapascal", "gigapascals")),
    measure(&["bar"], ("bar", "bars"), ("bar", "bars")),
    measure(&["mbar"], ("milibar", "milibares"), ("millibar", "millibars")),
    measure(&["atm"], ("atmosfera", "atmosferas"), ("atmosphere", "atmospheres")),
    measure(&["psi", "PSI"], ("libra por polegada quadrada", "libras por polegada quadrada"), ("pound per square inch", "pounds per square inch")),
    measure(&["mmHg"], ("milímetro de mercúrio", "milímetros de mercúrio"), ("millimeter of mercury", "millimeters of mercury")),
    // Frequency, sound, light and image
    measure(&["Hz", "hz"], ("hertz", "hertz"), ("hertz", "hertz")),
    measure(&["kHz", "KHz"], ("quilohertz", "quilohertz"), ("kilohertz", "kilohertz")),
    measure(&["MHz"], ("megahertz", "megahertz"), ("megahertz", "megahertz")),
    measure(&["GHz"], ("gigahertz", "gigahertz"), ("gigahertz", "gigahertz")),
    measure(&["THz"], ("terahertz", "terahertz"), ("terahertz", "terahertz")),
    measure(&["dB"], ("decibel", "decibéis"), ("decibel", "decibels")),
    measure(&["lm"], ("lúmen", "lúmens"), ("lumen", "lumens")),
    measure(&["lx"], ("lux", "lux"), ("lux", "lux")),
    measure(&["px"], ("pixel", "pixels"), ("pixel", "pixels")),
    measure(&["MP"], ("megapixel", "megapixels"), ("megapixel", "megapixels")),
    measure(&["fps", "FPS"], ("quadro por segundo", "quadros por segundo"), ("frame per second", "frames per second")),
    measure(&["dpi", "DPI", "ppi", "PPI"], ("ponto por polegada", "pontos por polegada"), ("dot per inch", "dots per inch")),
    measure(&["ppm"], ("parte por milhão", "partes por milhão"), ("part per million", "parts per million")),
    // Data. Written as "gigabytes", one of the voices says "gigabits" in Portuguese, which is another amount.
    measure(&["B"], ("báiti", "báitis"), ("byte", "bytes")),
    measure(&["KB", "kB", "kb"], ("kilobáiti", "kilobáitis"), ("kilobyte", "kilobytes")),
    measure(&["MB", "mb"], ("megabáiti", "megabáitis"), ("megabyte", "megabytes")),
    measure(&["GB", "gb"], ("gigabáiti", "gigabáitis"), ("gigabyte", "gigabytes")),
    measure(&["TB", "tb"], ("terabáiti", "terabáitis"), ("terabyte", "terabytes")),
    measure(&["PB"], ("petabáiti", "petabáitis"), ("petabyte", "petabytes")),
    measure(&["EB"], ("exabáiti", "exabáitis"), ("exabyte", "exabytes")),
    measure(&["KiB"], ("kibibáiti", "kibibáitis"), ("kibibyte", "kibibytes")),
    measure(&["MiB"], ("mebibáiti", "mebibáitis"), ("mebibyte", "mebibytes")),
    measure(&["GiB"], ("gibibáiti", "gibibáitis"), ("gibibyte", "gibibytes")),
    measure(&["TiB"], ("tebibáiti", "tebibáitis"), ("tebibyte", "tebibytes")),
    measure(&["Mb"], ("megabit", "megabits"), ("megabit", "megabits")),
    measure(&["Gb"], ("gigabit", "gigabits"), ("gigabit", "gigabits")),
    measure(&["Tb"], ("terabit", "terabits"), ("terabit", "terabits")),
    measure(&["kbps", "Kbps"], ("kilobit por segundo", "kilobits por segundo"), ("kilobit per second", "kilobits per second")),
    measure(&["Mbps", "mbps"], ("megabit por segundo", "megabits por segundo"), ("megabit per second", "megabits per second")),
    measure(&["Gbps", "gbps"], ("gigabit por segundo", "gigabits por segundo"), ("gigabit per second", "gigabits per second")),
    measure(&["Tbps"], ("terabit por segundo", "terabits por segundo"), ("terabit per second", "terabits per second")),
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_way_of_writing_belongs_to_one_measure() {
        let mut all: Vec<_> = MEASURES.iter().flat_map(|measure| measure.written).collect();
        let count = all.len();
        all.sort();
        all.dedup();
        assert_eq!(all.len(), count);
    }
}
