
class shapeMain
{
    public static void main(String args[])
    {
        Shape[] s=new Shape[3];
        s[0]=new circle("circle",20.0);
        s[1]=new triangle("triangle",15.0,29.0);
        s[2]=new square("square",40.0);
        for(Shape shape:s)
        {
            shape.draw();
            shape.erase();
            System.out.println();
        }
    }
    
}
public class Shape
{
    public String name;
    public Shape(String name)
    {
        this.name=name;
        
    }
    
    public void draw()
    {
        System.out.println("darawing the shape:"+name);
        
    }
    public void erase()
    {
        System.out.println("erasing shape:"+name);
    }
}

class circle extends Shape
{
    private double radius;
    public circle(String name,double radius)
    {
        super(name);
        this.radius=radius;
    }
    public void draw()
    {
        System.out.println("drawing a circle of radius "+radius);
        
        
    }
    public void erase()
    {
        System.out.println("erasing a cicle of radius of "+radius);
        
    }
}
class triangle extends Shape
{
    private double base;
    private double height;
    public triangle(String name,double base,double height)
    {
        super(name);
        this.base=base;
        this.height=height;
    }
    public void draw()
    {
        System.out.println("drawing a trianglr of base "+base+" height of"+height);
        
    }
    public void erase()
    {
         System.out.println("erasing a triangle of base "+base+" height of"+height);
        
    }
}
class square extends Shape
{
    private double side;
    public square(String name,double side)
    {
        super(name);
        this.side=side;
    }
    public void draw()
    {
        System.out.println("drawing a square of side  "+side);
        
        
    }
    public void erase()
    {
        System.out.println("erasing a square of side of "+side);
        
    }
}